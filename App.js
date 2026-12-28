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
import { roleForUser, can, permissionsForUser, validateAddManager, validateRemoveManager, validateSetPersonPermissions } from './lib/permissions';
import { loadManagers, saveManagers, loadParticipants, saveParticipants } from './lib/store';
import { applyOwnParticipantPatch, resetForNewShow } from './lib/participants';
import { OWNER_USERNAME } from './data';

const Drawer = createDrawerNavigator();
const SESSION_KEY = 'spoken-session-user';

export default function App() {
  // ברירת המחדל היא אורח: צופים בלי חשבון, ופעולות עריכה מוסתרות.
  const [userName, setUserName] = useState(null);
  const [managers, setManagers] = useState({});
  const [participants, setParticipants] = useState([]);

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
  }, []);

  const role = roleForUser(userName, managers);
  const isOwner = role === 'owner';
  const myPermissions = permissionsForUser(userName, managers);
  const canEdit = can(role, 'editParticipants', myPermissions);

  // מינוי/הסרת מנהלים: נאכף כאן בלוגיקה, לא רק בהסתרת מסך.
  const addManager = async (username) => {
    const result = validateAddManager(userName, managers, username);
    if (!result.ok) return result;
    setManagers(result.managers);
    await saveManagers(result.managers);
    return result;
  };
  const removeManager = async (username) => {
    const result = validateRemoveManager(userName, managers, username);
    if (!result.ok) return result;
    setManagers(result.managers);
    await saveManagers(result.managers);
    return result;
  };

  const setPersonPermissions = async (username, permissions) => {
    const result = validateSetPersonPermissions(userName, managers, username, permissions);
    if (!result.ok) return result;
    setManagers(result.managers);
    await saveManagers(result.managers);
    return result;
  };

  const updateParticipants = async (next) => {
    if (!can(role, 'editParticipants', myPermissions)) return false;
    setParticipants(next);
    await saveParticipants(next);
    return true;
  };

  // כל משתתף יכול לעדכן תמונת פרופיל וסרטונים של עצמו בלבד,
  // גם בלי הרשאות מנהל. האכיפה כאן בלוגיקה, לא רק בממשק.
  const updateOwnParticipant = async (participantId, patch) => {
    const result = applyOwnParticipantPatch(participants, userName, participantId, patch);
    if (!result.ok) return false;
    setParticipants(result.participants);
    await saveParticipants(result.participants);
    return true;
  };

  // מועד מופע חדש: הבית מתנקה, המשתתפים והסרטונים נשארים
  // בלשונית המשתתפים עד שמסמנים ליינאפ חדש.
  const handleNewShowDate = async (localVideos) => {
    if (!can(role, 'editShow', myPermissions)) return false;
    const next = resetForNewShow(participants, localVideos, OWNER_USERNAME);
    setParticipants(next);
    await saveParticipants(next);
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
            {() => <HomeScreen userName={userName} role={role} permissions={myPermissions} participants={participants} onNewShowDate={handleNewShowDate} />}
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
                onLogin={setUserName}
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
                  managers={managers}
                  onAddManager={addManager}
                  onRemoveManager={removeManager}
                  onSetPersonPermissions={setPersonPermissions}
                />
              )}
            </Drawer.Screen>
          )}
        </Drawer.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
