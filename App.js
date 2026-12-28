import 'react-native-gesture-handler';
import React, { useState, useEffect } from 'react';
import { TouchableOpacity } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import HomeScreen from './HomeScreen';
import ParticipantsScreen from './ParticipantsScreen';
import ContactScreen from './ContactScreen';
import AuthScreen from './AuthScreen';
import PermissionsScreen from './PermissionsScreen';
import RsvpModal from './components/RsvpModal';
import { roleForUser, can, permissionsForUser, validateAddManager, validateRemoveManager, validateSetPersonPermissions } from './lib/permissions';
import { loadManagers, saveManagers, loadParticipants, saveParticipants, loadShowNotification, saveShowNotification, loadRsvps, saveRsvps } from './lib/store';
import { createShowNotification, answerRsvp, myRsvp, summarizeRsvps } from './lib/notifications';
import { registerServiceWorker, showLocalNotification, subscribeToPush } from './lib/push';
import {
  apiEnabled, fetchState, putShow, putParticipants, putManagers,
  postRsvp, uploadMyMedia,
} from './lib/api';
import { formatShowDate } from './lib/show';
import { applyOwnParticipantPatch, resetForNewShow } from './lib/participants';
import { OWNER_USERNAME } from './data';

const Drawer = createDrawerNavigator();
const SESSION_KEY = 'spoken-session-user';

export default function App() {
  // ברירת המחדל היא אורח: צופים בלי חשבון, ופעולות עריכה מוסתרות.
  const [userName, setUserName] = useState(null);
  const [managers, setManagers] = useState({});
  const [participants, setParticipants] = useState([]);
  const [showNotification, setShowNotification] = useState(null);
  const [rsvps, setRsvps] = useState({});
  const [rsvpOpen, setRsvpOpen] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(SESSION_KEY)
      .then((saved) => {
        if (saved) setUserName(saved);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadManagers().then(setManagers).catch(() => {});
    loadParticipants().then(setParticipants).catch(() => {});
    loadShowNotification().then(setShowNotification).catch(() => {});
    loadRsvps().then(setRsvps).catch(() => {});
    registerServiceWorker().catch(() => {});
    // לחיצה על התראת הפוש בטלפון פותחת את מענה ההגעה.
    try {
      if (typeof window !== 'undefined' && window.location
        && new URLSearchParams(window.location.search).get('rsvp') === '1') {
        setRsvpOpen(true);
      }
      if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
        navigator.serviceWorker.addEventListener('message', (event) => {
          if (event.data && event.data.type === 'spoken-open-rsvp') setRsvpOpen(true);
        });
      }
    } catch (e) {}
    if (apiEnabled()) refreshFromServer().catch(() => {});
  }, []);

  // טעינת מצב מהשרת: מופע, משתתפים, התראה, אישורי הגעה והרשאות.
  const [serverShow, setServerShow] = useState(null);
  const [serverMe, setServerMe] = useState(null);
  const refreshFromServer = async () => {
    const state = await fetchState();
    if (state.show) setServerShow(state.show);
    if (Array.isArray(state.participants)) setParticipants(state.participants);
    if (state.notification) setShowNotification(state.notification);
    if (state.me) setServerMe(state.me);
    if (state.managers) setManagers(state.managers);
    if (state.notification && state.myRsvp && userName) {
      setRsvps((prev) => ({
        ...prev,
        [state.notification.id]: {
          ...(prev[state.notification.id] || {}),
          [userName]: { choice: state.myRsvp },
        },
      }));
    }
    if (state.notification && state.rsvpSummary) {
      const seeded = {};
      Object.entries(state.rsvpSummary).forEach(([choice, names]) => {
        (names || []).forEach((name) => { seeded[name] = { choice }; });
      });
      setRsvps((prev) => ({ ...prev, [state.notification.id]: seeded }));
    }
    return state;
  };

  const role = serverMe && serverMe.username === userName
    ? serverMe.role
    : roleForUser(userName, managers);
  const isOwner = role === 'owner';
  const myPermissions = serverMe && serverMe.username === userName && serverMe.permissions
    ? serverMe.permissions
    : permissionsForUser(userName, managers);
  const canEdit = can(role, 'editParticipants', myPermissions);

  // מינוי/הסרת מנהלים: נאכף כאן בלוגיקה, לא רק בהסתרת מסך.
  const addManager = async (username) => {
    const result = validateAddManager(userName, managers, username);
    if (!result.ok) return result;
    setManagers(result.managers);
    await saveManagers(result.managers);
    if (apiEnabled()) { try { await putManagers(result.managers); } catch (e) {} }
    return result;
  };
  const removeManager = async (username) => {
    const result = validateRemoveManager(userName, managers, username);
    if (!result.ok) return result;
    setManagers(result.managers);
    await saveManagers(result.managers);
    if (apiEnabled()) { try { await putManagers(result.managers); } catch (e) {} }
    return result;
  };

  const setPersonPermissions = async (username, permissions) => {
    const result = validateSetPersonPermissions(userName, managers, username, permissions);
    if (!result.ok) return result;
    setManagers(result.managers);
    await saveManagers(result.managers);
    if (apiEnabled()) { try { await putManagers(result.managers); } catch (e) {} }
    return result;
  };

  const updateParticipants = async (next) => {
    if (!can(role, 'editParticipants', myPermissions)) return false;
    setParticipants(next);
    await saveParticipants(next);
    if (apiEnabled()) {
      try { await putParticipants(next); await refreshFromServer(); } catch (e) {}
    }
    return true;
  };

  // כל משתתף יכול לעדכן תמונת פרופיל וסרטונים של עצמו בלבד,
  // גם בלי הרשאות מנהל. האכיפה כאן בלוגיקה, לא רק בממשק.
  const updateOwnParticipant = async (participantId, patch) => {
    if (apiEnabled()) {
      try {
        if (patch && patch.photoUri) {
          await uploadMyMedia('photo', patch.photoUri);
        } else if (patch && Array.isArray(patch.videos) && patch.videos[0] && patch.videos[0].url) {
          await uploadMyMedia('video', patch.videos[0].url, patch.videos[0].title);
        }
        await refreshFromServer();
        return true;
      } catch (e) {
        return false;
      }
    }
    const result = applyOwnParticipantPatch(participants, userName, participantId, patch);
    if (!result.ok) return false;
    setParticipants(result.participants);
    await saveParticipants(result.participants);
    return true;
  };

  // מועד מופע חדש: הבית מתנקה, המשתתפים והסרטונים נשארים
  // בלשונית המשתתפים עד שמסמנים ליינאפ חדש.
  const handleNewShowDate = async (localVideos, updatedShow) => {
    if (!can(role, 'editShow', myPermissions)) return false;
    const next = resetForNewShow(participants, localVideos, OWNER_USERNAME);
    setParticipants(next);
    await saveParticipants(next);
    if (apiEnabled() && updatedShow) {
      // השרת מאפס ליינאפ, יוצר התראה ושולח פוש לכל הנרשמים.
      try { await putShow(updatedShow); } catch (e) {}
    }
    // התראה לכל הנרשמים: האם אתה בעניין להגיע? קהל או מקריא שירה.
    if (updatedShow && updatedShow.dateISO) {
      const notification = createShowNotification(updatedShow);
      setShowNotification(notification);
      await saveShowNotification(notification);
      await showLocalNotification(
        notification.title,
        `${formatShowDate(updatedShow.dateISO)} · ${updatedShow.location || ''}\n${notification.question} סמן באפליקציה: קהל או מקריא שירה.`
      );
    }
    return true;
  };

  const handleAnswerRsvp = async (choice) => {
    if (!showNotification || !userName) return false;
    const result = answerRsvp(rsvps, showNotification.id, userName, choice);
    if (!result.ok) return false;
    setRsvps(result.rsvps);
    await saveRsvps(result.rsvps);
    if (apiEnabled()) {
      try { await postRsvp(choice); await refreshFromServer(); } catch (e) {}
    }
    return true;
  };

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Drawer.Navigator
          screenOptions={({ navigation }) => ({
            drawerPosition: 'right',
            headerTitleAlign: 'center',
            headerRight: () => (
              <TouchableOpacity
                style={{ marginRight: 20, padding: 6 }}
                onPress={() => navigation.toggleDrawer()}
                accessibilityRole="button"
                accessibilityLabel="פתיחת התפריט"
              >
                <MaterialCommunityIcons name="menu" size={32} color="#1A1A1A" />
              </TouchableOpacity>
            ),
            headerLeft: () => null,
            drawerLabelStyle: {
              fontSize: 18,
              fontWeight: 'bold',
              textAlign: 'right',
            },
            drawerActiveTintColor: '#D32F2F',
          })}
        >
          <Drawer.Screen
            name="Home"
            options={{
              title: 'מסך ראשי',
              drawerIcon: ({ color, size }) => (
                <MaterialCommunityIcons name="home" size={size} color={color} />
              ),
            }}
          >
            {() => (
              <HomeScreen
                userName={userName}
                role={role}
                permissions={myPermissions}
                participants={participants}
                onNewShowDate={handleNewShowDate}
                showNotification={showNotification}
                myRsvpChoice={showNotification ? myRsvp(rsvps, showNotification.id, userName) : null}
                rsvpSummary={showNotification ? summarizeRsvps(rsvps, showNotification.id) : null}
                onAnswerRsvp={handleAnswerRsvp}
                serverShow={serverShow}
              />
            )}
          </Drawer.Screen>

          <Drawer.Screen
            name="Participants"
            options={{
              title: 'רשימת משתתפים',
              drawerIcon: ({ color, size }) => (
                <MaterialCommunityIcons name="account-music" size={size} color={color} />
              ),
            }}
          >
            {() => (
              <ParticipantsScreen
                participants={participants}
                userName={userName}
                onUpdateOwnParticipant={updateOwnParticipant}
                canEdit={canEdit}
                canDelete={can(role, 'deleteContent')}
                onUpdateParticipants={updateParticipants}
              />
            )}
          </Drawer.Screen>

          <Drawer.Screen
            name="Contact"
            options={{
              title: 'דברו איתנו',
              drawerIcon: ({ color, size }) => (
                <MaterialCommunityIcons name="microphone-variant" size={size} color={color} />
              ),
            }}
          >
            {() => <ContactScreen />}
          </Drawer.Screen>

          <Drawer.Screen
            name="Auth"
            options={{
              title: userName ? 'החשבון שלי' : 'התחברות',
              drawerIcon: ({ color, size }) => (
                <MaterialCommunityIcons
                  name={userName ? 'account-circle' : 'login'}
                  size={size}
                  color={color}
                />
              ),
            }}
          >
            {() => (
              <AuthScreen
                userName={userName}
                role={role}
                permissions={myPermissions}
                isParticipant={participants.some(
                  (p) => (p.username || p.name) === userName
                )}
                hasShowNotification={!!showNotification}
                onOpenRsvp={() => setRsvpOpen(true)}
                onLogin={(name) => { setUserName(name); if (apiEnabled()) { refreshFromServer().catch(() => {}); subscribeToPush().catch(() => {}); } }}
                onLogout={() => setUserName(null)}
              />
            )}
          </Drawer.Screen>
          {isOwner && (
            <Drawer.Screen
              name="Permissions"
              options={{
                title: 'ניהול הרשאות',
                drawerIcon: ({ color, size }) => (
                  <MaterialCommunityIcons name="shield-crown" size={size} color={color} />
                ),
              }}
            >
              {() => (
                <PermissionsScreen
                  userName={userName}
                  role={role}
                  managers={managers}
                  participants={participants}
                  onAddManager={addManager}
                  onRemoveManager={removeManager}
                  onSetPersonPermissions={setPersonPermissions}
                />
              )}
            </Drawer.Screen>
          )}
        </Drawer.Navigator>
        <RsvpModal
          visible={rsvpOpen && !!userName && !!showNotification}
          notification={showNotification}
          myChoice={showNotification ? myRsvp(rsvps, showNotification.id, userName) : null}
          summary={showNotification ? summarizeRsvps(rsvps, showNotification.id) : null}
          canSeeSummary={role === 'owner' || role === 'manager'}
          onAnswer={handleAnswerRsvp}
          onClose={() => setRsvpOpen(false)}
        />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
