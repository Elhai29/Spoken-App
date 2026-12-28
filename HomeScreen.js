import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, Dimensions, ScrollView, TouchableOpacity,
  FlatList, ActivityIndicator, Image, Modal, TextInput, Platform, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Calendar from 'expo-calendar';
import * as ImagePicker from 'expo-image-picker';
import { Video, ResizeMode } from 'expo-av';

import { NEXT_SHOW } from './data';
import { can, ROLE_LABELS, roleHeadline } from './lib/permissions';
import { loadShow, saveShow, loadLocalVideos, saveLocalVideos } from './lib/store';
import { countdownText, formatShowDate, isShowPast, validateShowInput, showDateToInputs } from './lib/show';
import MessageModal from './components/MessageModal';
import { nextShowParticipants } from './lib/participants';
import { RSVP_CHOICES } from './lib/notifications';

const { width } = Dimensions.get('window');
const cardWidth = Math.min(width * 0.45, 220);

export default function HomeScreen({
  userName, role, permissions, participants = [], onNewShowDate,
  showNotification, myRsvpChoice, rsvpSummary, onAnswerRsvp, serverShow,
}) {
  // העיפרון ועריכת המופע: לכל המנהלים עם הרשאת עריכת מופע, לא למשתמשים/אורחים.
  const canEditShow = can(role, 'editShow', permissions);
  const canEditVideos = can(role, 'editVideos', permissions);
  const canEditContent = can(role, 'editContent', permissions);
  const [show, setShow] = useState(NEXT_SHOW);
  const [timeLeft, setTimeLeft] = useState(() => countdownText(NEXT_SHOW.dateISO));
  const [localVideos, setLocalVideos] = useState([]);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editTicketsUrl, setEditTicketsUrl] = useState('');
  const [editError, setEditError] = useState('');
  const [quickEditOpen, setQuickEditOpen] = useState(false);
  const [quickDate, setQuickDate] = useState('');
  const [quickTime, setQuickTime] = useState('');
  const [quickLocation, setQuickLocation] = useState('');
  const [quickError, setQuickError] = useState('');
  const [isPicking, setIsPicking] = useState(false);
  const [message, setMessage] = useState(null);

  const showPast = isShowPast(show.dateISO);

  // עדכון מופע וסרטונים מקומיים נשמרים במכשיר ונטענים מחדש.
  useEffect(() => {
    if (serverShow && serverShow.dateISO) setShow(serverShow);
  }, [serverShow]);

  useEffect(() => {
    loadShow().then((local) => { if (!serverShow) setShow(local); }).catch(() => {});
    loadLocalVideos().then(setLocalVideos).catch(() => {});
  }, []);

  // ספירה לאחור שמתעדכנת כל שנייה ומתחילה מיד (לא "מחשב זמן...").
  useEffect(() => {
    setTimeLeft(countdownText(show.dateISO));
    const interval = setInterval(() => setTimeLeft(countdownText(show.dateISO)), 1000);
    return () => clearInterval(interval);
  }, [show.dateISO]);

  // מסך הבית מציג רק את מי שסומן למופע הקרוב, לא את כל המשתתפים,
  // והסרטונים בבית הם רק של משתתפי המופע הקרוב. שאר הסרטונים
  // נשארים בגלריות בלשונית המשתתפים.
  const lineup = useMemo(() => nextShowParticipants(participants), [participants]);

  const videos = useMemo(() => {
    const fromLineup = lineup.flatMap((p) =>
      p.videos.map((v) => ({ ...v, ownerName: p.name }))
    );
    return [...localVideos, ...fromLineup];
  }, [localVideos, lineup]);

  const openEditShow = () => {
    if (!canEditShow) {
      setMessage({ title: 'אין הרשאה', body: 'רק מחבר האפליקציה או מנהל יכולים לעדכן את המופע.' });
      return;
    }
    const inputs = showDateToInputs(show.dateISO);
    setEditDate(inputs.dateStr);
    setEditTime(inputs.timeStr);
    setEditLocation(show.location);
    setEditTitle(show.title || '');
    setEditNote(show.note || '');
    setEditTicketsUrl(show.ticketsUrl || '');
    setEditError('');
    setEditOpen(true);
  };

  // מועד חדש = בית נקי: המשתתפים והסרטונים עוברים ללשונית
  // המשתתפים (לא נמחקים), ומסמנים ליינאפ חדש משם.
  const resetHomeForNewDate = async (previousShow, updatedShow) => {
    if (updatedShow.dateISO === previousShow.dateISO) return false;
    if (onNewShowDate) await onNewShowDate(localVideos, updatedShow);
    setLocalVideos([]);
    await saveLocalVideos([]);
    return true;
  };

  const saveEditShow = async () => {
    if (!canEditShow) {
      setEditError('אין לך הרשאה לעדכן את המופע.');
      return;
    }
    const result = validateShowInput(editDate, editTime, editLocation, {
      title: editTitle, note: editNote, ticketsUrl: editTicketsUrl,
    });
    if (!result.ok) {
      setEditError(result.error);
      return;
    }
    const updated = {
      ...show, title: result.title, dateISO: result.dateISO,
      location: result.location, note: result.note, ticketsUrl: result.ticketsUrl,
    };
    setShow(updated);
    await saveShow(updated);
    const wasReset = await resetHomeForNewDate(show, updated);
    setEditOpen(false);
    setMessage({
      title: 'המופע החדש עודכן ✅',
      body: wasReset
        ? 'נקבע מועד חדש, אז מסך הבית התנקה: המשתתפים והסרטונים עברו ללשונית המשתתפים ולא נמחקו. סמן משם מי מופיע במופע החדש, והם יופיעו בבית. העדכון נשמר כרגע במכשיר הזה בלבד.'
        : 'המופע נשמר ומוצג במסך הבית עם ספירה לאחור. שים לב: כרגע העדכון נשמר במכשיר הזה בלבד. כדי שיופיע אצל כל המבקרים צריך backend משותף, או לעדכן את NEXT_SHOW ב־data.js ולפרסם גרסה חדשה.',
    });
  };

  // עריכה מהירה של מיקום וזמן מהעיפרון הקטן ליד פרטי המופע.
  const openQuickEdit = () => {
    if (!canEditShow) return;
    const inputs = showDateToInputs(show.dateISO);
    setQuickDate(inputs.dateStr);
    setQuickTime(inputs.timeStr);
    setQuickLocation(show.location || '');
    setQuickError('');
    setQuickEditOpen(true);
  };

  const saveQuickEdit = async () => {
    if (!canEditShow) {
      setQuickError('אין לך הרשאה לעדכן את המופע.');
      return;
    }
    const result = validateShowInput(quickDate, quickTime, quickLocation, {
      title: show.title, note: show.note, ticketsUrl: show.ticketsUrl,
    });
    if (!result.ok) {
      setQuickError(result.error);
      return;
    }
    const updated = { ...show, dateISO: result.dateISO, location: result.location };
    setShow(updated);
    await saveShow(updated);
    const wasReset = await resetHomeForNewDate(show, updated);
    setQuickEditOpen(false);
    setMessage({
      title: 'המיקום והזמן עודכנו ✅',
      body: wasReset
        ? 'נקבע מועד חדש, אז מסך הבית התנקה: המשתתפים והסרטונים עברו ללשונית המשתתפים ולא נמחקו. סמן משם מי מופיע במופע החדש. העדכון נשמר כרגע במכשיר הזה בלבד.'
        : 'פרטי המופע הבא נשמרו ומוצגים במסך הבית. כרגע העדכון נשמר במכשיר הזה בלבד; לפרסום לכל המבקרים צריך backend משותף.',
    });
  };

  const addVideoFromGallery = async () => {
    if (!canEditVideos) {
      setMessage({ title: 'אין הרשאה', body: 'רק מחבר האפליקציה או מנהל יכולים להוסיף סרטונים.' });
      return;
    }
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        setMessage({ title: 'הרשאה נדחתה', body: 'יש לאשר גישה לגלריה כדי לבחור סרטון.' });
        return;
      }
      setIsPicking(true);
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsEditing: true,
        quality: 1,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        setLocalVideos((prev) => {
          const next = [
            { id: `local-${Date.now()}`, title: 'ביצוע חדש', ownerName: userName || 'אורח', url: result.assets[0].uri },
            ...prev,
          ];
          saveLocalVideos(next);
          return next;
        });
        setMessage({
          title: 'הסרטון נוסף 🎬',
          body: 'הסרטון מופיע עכשיו במסך הבית במכשיר הזה. פרסום לכל המשתמשים יתאפשר כשיוקם שרת אחסון.',
        });
      }
    } catch (e) {
      setMessage({ title: 'תקלה', body: 'לא הצלחנו לפתוח את הגלריה. נסו שוב.' });
    } finally {
      setIsPicking(false);
    }
  };

  const addToCalendar = async () => {
    const start = new Date(show.dateISO);
    const end = new Date(start.getTime() + 2.5 * 60 * 60 * 1000);

    // בווב: מורידים קובץ יומן ICS שאפשר לפתוח בכל יומן.
    if (Platform.OS === 'web') {
      try {
        const stamp = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
        const ics = [
          'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//spoken IL//HE', 'BEGIN:VEVENT',
          `UID:${Date.now()}@spokenil`, `DTSTAMP:${stamp(new Date())}`,
          `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
          `SUMMARY:${show.title}`, `LOCATION:${show.location}`,
          'END:VEVENT', 'END:VCALENDAR',
        ].join('\r\n');
        const blob = new Blob([ics], { type: 'text/calendar' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'spoken-show.ics';
        a.click();
        URL.revokeObjectURL(url);
        setMessage({ title: 'קובץ יומן הורד 📅', body: 'פתחו את הקובץ שהורד כדי להוסיף את המופע ליומן.' });
      } catch (e) {
        setMessage({ title: 'תקלה', body: 'לא הצלחנו ליצור קובץ יומן.' });
      }
      return;
    }

    try {
      const { status } = await Calendar.requestCalendarPermissionsAsync();
      if (status !== 'granted') {
        setMessage({ title: 'הרשאה נדחתה', body: 'יש לאשר גישה ליומן כדי להוסיף את המופע.' });
        return;
      }
      const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const writable = calendars.filter((cal) => cal.allowsModifications);
      const target = writable.find((cal) => cal.isPrimary) || writable[0];
      if (!target) {
        setMessage({ title: 'לא נמצא יומן', body: 'לא נמצא יומן שאפשר לכתוב אליו במכשיר.' });
        return;
      }
      await Calendar.createEventAsync(target.id, {
        title: show.title,
        startDate: start,
        endDate: end,
        location: show.location,
        notes: show.note || '',
        timeZone: 'Asia/Jerusalem',
      });
      setMessage({ title: 'יש! 📅', body: 'המופע נוסף ליומן שלך בהצלחה.' });
    } catch (error) {
      setMessage({ title: 'תקלה', body: 'לא הצלחנו להוסיף את האירוע ליומן.' });
    }
  };

  const deleteLocalVideo = (item) => {
    if (!canEditVideos) return;
    setLocalVideos((prev) => {
      const next = prev.filter((v) => v.id !== item.id);
      saveLocalVideos(next);
      return next;
    });
  };

  // הסרטונים ממשיכים לצד שמאל מהראשון, ולכן גוללים ימינה
  // בגרירה/החלקה, בלי חיצי בחירה.

  const renderVideo = ({ item }) => (
    <TouchableOpacity
      style={styles.videoCard}
      onPress={() => setSelectedVideo(item)}
      accessibilityRole="button"
      accessibilityLabel={`צפייה בביצוע ${item.title} של ${item.ownerName}`}
    >
      <View style={styles.videoPlaceholder}>
        <MaterialCommunityIcons
          name={item.url ? 'play-circle-outline' : 'movie-open-outline'}
          size={44}
          color="rgba(255,255,255,0.75)"
        />
        {!item.url && <Text style={styles.videoSoonText}>הסרטון יעלה בקרוב</Text>}
      </View>
      <View style={styles.videoTextContainer}>
        <Text style={styles.videoName}>{item.ownerName}</Text>
        <Text style={styles.videoStyleText}>{item.title}</Text>
        {canEditVideos && String(item.id).startsWith('local-') && (
          <TouchableOpacity
            onPress={() => deleteLocalVideo(item)}
            accessibilityRole="button"
            accessibilityLabel={`מחיקת הסרטון ${item.title}`}
          >
            <Text style={styles.deleteVideoText}>מחיקה</Text>
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.welcomeText}>{userName ? `היי ${userName} 👋` : 'ברוכים הבאים 👋'}</Text>
        {!!userName && roleHeadline(role, participants.some(
          (p) => (p.username || p.name) === userName
        )) && (
          <Text style={styles.roleBadge}>
            {roleHeadline(role, participants.some(
              (p) => (p.username || p.name) === userName
            ))}
          </Text>
        )}

        {!!userName && showNotification && showNotification.dateISO === show.dateISO && !showPast && (
          <View style={styles.rsvpCard}>
            <Text style={styles.rsvpTitle}>🔔 {showNotification.title}</Text>
            <Text style={styles.rsvpText}>
              {formatShowDate(showNotification.dateISO)}
              {showNotification.location ? ` · ${showNotification.location}` : ''}
            </Text>
            <Text style={styles.rsvpQuestion}>{showNotification.question}</Text>
            <Text style={styles.rsvpText}>סמן לאיזו מטרה אתה מגיע:</Text>
            {RSVP_CHOICES.map((choice) => {
              const selected = myRsvpChoice === choice.key;
              return (
                <TouchableOpacity
                  key={choice.key}
                  style={[styles.rsvpButton, selected && styles.rsvpButtonSelected]}
                  onPress={() => onAnswerRsvp && onAnswerRsvp(choice.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={choice.label}
                >
                  <MaterialCommunityIcons
                    name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                    size={24}
                    color={selected ? '#FFF' : '#D32F2F'}
                  />
                  <Text style={[styles.rsvpButtonText, selected && styles.rsvpButtonTextSelected]}>
                    {choice.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
            {!!myRsvpChoice && (
              <Text style={styles.rsvpSaved}>התשובה נשמרה ✓ אפשר לשנות בכל רגע.</Text>
            )}
            {(role === 'owner' || role === 'manager') && rsvpSummary && (
              <View style={styles.rsvpSummaryBox}>
                <Text style={styles.rsvpSummaryTitle}>אישורי הגעה עד כה</Text>
                <Text style={styles.rsvpText}>
                  🎤 מקריאי שירה ({rsvpSummary.reader.length}):
                  {rsvpSummary.reader.length ? ` ${rsvpSummary.reader.join(', ')}` : ' עדיין אין'}
                </Text>
                <Text style={styles.rsvpText}>
                  🎧 קהל ({rsvpSummary.audience.length}):
                  {rsvpSummary.audience.length ? ` ${rsvpSummary.audience.join(', ')}` : ' עדיין אין'}
                </Text>
                <Text style={styles.rsvpText}>
                  לא מגיעים ({rsvpSummary['not-coming'].length}):
                  {rsvpSummary['not-coming'].length ? ` ${rsvpSummary['not-coming'].join(', ')}` : ' עדיין אין'}
                </Text>
              </View>
            )}
          </View>
        )}

        <View style={styles.logoContainer}>
          <Image
            source={require('./assets/logo.png')}
            style={styles.logoImage}
            resizeMode="contain"
            accessibilityLabel="הלוגו של spoken IL"
          />
        </View>

        <View style={styles.countdownCard}>
          {canEditShow && (
            <TouchableOpacity
              style={styles.editShowButton}
              onPress={openEditShow}
              accessibilityRole="button"
              accessibilityLabel="עריכת פרטי המופע"
            >
              <MaterialCommunityIcons name="pencil" size={20} color="#666" />
            </TouchableOpacity>
          )}

          {showPast ? (
            <>
              <Text style={styles.countdownTitle}>מופע חדש יפורסם בקרוב 🎤</Text>
              <Text style={styles.soonText}>
                אנחנו מכינים את המופע הבא. עקבו כאן לעדכון על התאריך והמיקום.
              </Text>
              {canEditShow && (
                <TouchableOpacity
                  style={styles.pencilRowButton}
                  onPress={openQuickEdit}
                  accessibilityRole="button"
                  accessibilityLabel="עריכת מיקום וזמן המופע הבא"
                >
                  <MaterialCommunityIcons name="pencil" size={18} color="#D32F2F" />
                  <Text style={styles.pencilRowText}>עדכון מיקום וזמן המופע הבא</Text>
                </TouchableOpacity>
              )}
            </>
          ) : (
            <>
              <Text style={styles.showTitle}>{show.title}</Text>
              <Text style={styles.countdownTitle}>המופע הבא מתחיל בעוד: ⌛</Text>
              <View style={styles.timerBox}>
                <Text style={styles.timerText}>{timeLeft || 'המופע מתחיל!'}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.showMetaRow}>
                <View style={styles.showMetaText}>
                  <Text style={styles.locationText}>📍 {show.location}</Text>
                  {!!show.note && <Text style={styles.noteText}>💡 {show.note}</Text>}
                  <Text style={styles.dateText}>📅 {formatShowDate(show.dateISO)}</Text>
                </View>
                {canEditShow && (
                  <TouchableOpacity
                    style={styles.pencilButton}
                    onPress={openQuickEdit}
                    accessibilityRole="button"
                    accessibilityLabel="עריכת מיקום וזמן המופע הבא"
                  >
                    <MaterialCommunityIcons name="pencil" size={18} color="#D32F2F" />
                  </TouchableOpacity>
                )}
              </View>
              <TouchableOpacity
                style={styles.calendarButton}
                onPress={addToCalendar}
                accessibilityRole="button"
                accessibilityLabel="הוספת המופע ליומן"
              >
                <Text style={styles.calendarButtonText}>הוסף ליומן שלי 🗓️</Text>
              </TouchableOpacity>
              {!!show.ticketsUrl && (
                <TouchableOpacity
                  style={styles.ticketsButton}
                  onPress={() => Linking.openURL(show.ticketsUrl)}
                  accessibilityRole="button"
                  accessibilityLabel="רכישת כרטיסים למופע"
                >
                  <Text style={styles.ticketsButtonText}>לרכישת כרטיסים 🎟️</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>ביצועים מהמופע האחרון 🎬</Text>
          {canEditVideos && (
            <TouchableOpacity
              style={styles.addVideoButton}
              onPress={addVideoFromGallery}
              disabled={isPicking}
              accessibilityRole="button"
              accessibilityLabel="הוספת סרטון מהגלריה"
            >
              {isPicking ? (
                <ActivityIndicator size="small" color="#D32F2F" />
              ) : (
                <MaterialCommunityIcons name="plus-circle" size={32} color="#D32F2F" />
              )}
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.videoScrollWrap}>
          <FlatList
            data={videos}
            renderItem={renderVideo}
            keyExtractor={(item) => item.id}
            horizontal
            inverted
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.videoScrollContainer}
            snapToInterval={cardWidth + 15}
            decelerationRate="fast"
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                עדיין אין סרטונים למופע הקרוב. סמן משתתפים בלשונית המשתתפים, והסרטונים שלהם יופיעו כאן.
              </Text>
            }
          />
          {videos.length > 1 && (
            <Text style={styles.videoHint}>👉 גללו ימינה לעוד סרטונים</Text>
          )}
        </View>

        <Text style={styles.sectionTitle}>משתתפי המופע הקרוב 🎤</Text>
        {lineup.length === 0 ? (
          <Text style={styles.lineupEmpty}>
            רשימת המשתתפים למופע הקרוב תפורסם בקרוב.
          </Text>
        ) : lineup.map((item) => (
          <View key={item.id} style={styles.performanceCard}>
            {item.photoUri ? (
              <Image
                source={{ uri: item.photoUri }}
                style={styles.avatarPhoto}
                accessibilityLabel={`תמונת הפרופיל של ${item.name}`}
              />
            ) : (
              <View style={styles.avatarCircle}>
                <MaterialCommunityIcons name="account-music" size={28} color="#FFF" />
              </View>
            )}
            <View style={styles.performanceInfo}>
              <Text style={styles.performanceName}>{item.name}</Text>
              <Text style={styles.performanceStyle}>{item.style}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* נגן ביצוע */}
      <Modal visible={selectedVideo !== null} animationType="slide" onRequestClose={() => setSelectedVideo(null)}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={() => setSelectedVideo(null)}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="סגירת הנגן"
            >
              <MaterialCommunityIcons name="close" size={30} color="#1A1A1A" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              {selectedVideo ? `${selectedVideo.ownerName} — ${selectedVideo.title}` : ''}
            </Text>
          </View>
          {selectedVideo && selectedVideo.url ? (
            <Video
              source={{ uri: selectedVideo.url }}
              style={styles.videoPlayer}
              useNativeControls
              resizeMode={ResizeMode.CONTAIN}
              shouldPlay
            />
          ) : (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="movie-open-outline" size={70} color="#CCCCCC" />
              <Text style={styles.emptyText}>הסרטון עדיין לא עלה. בקרוב כאן! 🎬</Text>
            </View>
          )}
        </SafeAreaView>
      </Modal>

      {/* עריכת מופע (מנהל בלבד) */}
      <Modal visible={editOpen} transparent animationType="fade" onRequestClose={() => setEditOpen(false)}>
        <View style={styles.veil}>
          <View style={styles.editCard}>
            <Text style={styles.editTitle}>עדכון המופע החדש</Text>
            <Text style={styles.fieldLabel}>כותרת המופע</Text>
            <TextInput
              style={styles.input}
              value={editTitle}
              onChangeText={setEditTitle}
              placeholder="מופע SPOKEN"
              placeholderTextColor="#999"
              accessibilityLabel="כותרת המופע"
            />
            <Text style={styles.fieldLabel}>תאריך (DD/MM/YYYY)</Text>
            <TextInput
              style={styles.input}
              value={editDate}
              onChangeText={setEditDate}
              placeholder="18/06/2026"
              placeholderTextColor="#999"
              keyboardType="numbers-and-punctuation"
              accessibilityLabel="תאריך המופע"
            />
            <Text style={styles.fieldLabel}>שעה (HH:MM)</Text>
            <TextInput
              style={styles.input}
              value={editTime}
              onChangeText={setEditTime}
              placeholder="20:30"
              placeholderTextColor="#999"
              keyboardType="numbers-and-punctuation"
              accessibilityLabel="שעת המופע"
            />
            <Text style={styles.fieldLabel}>מיקום</Text>
            <TextInput
              style={styles.input}
              value={editLocation}
              onChangeText={setEditLocation}
              placeholder="מועדון הופעות, תל אביב"
              placeholderTextColor="#999"
              accessibilityLabel="מיקום המופע"
            />
            {canEditContent && (<>
            <Text style={styles.fieldLabel}>תיאור / הערה</Text>
            <TextInput
              style={styles.input}
              value={editNote}
              onChangeText={setEditNote}
              placeholder="פרטים נוספים על המופע"
              placeholderTextColor="#999"
              accessibilityLabel="תיאור המופע"
            />
            <Text style={styles.fieldLabel}>קישור לכרטיסים (לא חובה)</Text>
            <TextInput
              style={[styles.input, styles.ltrInput]}
              value={editTicketsUrl}
              onChangeText={setEditTicketsUrl}
              placeholder="https://…"
              placeholderTextColor="#999"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="קישור לכרטיסים"
            />
            </>)}
            {!!editError && <Text style={styles.errorText}>{editError}</Text>}
            <TouchableOpacity style={styles.saveButton} onPress={saveEditShow} accessibilityRole="button">
              <Text style={styles.saveButtonText}>שמירה</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setEditOpen(false)} accessibilityRole="button">
              <Text style={styles.cancelButtonText}>ביטול</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* עריכה מהירה: מיקום וזמן בלבד (מנהל־על/מנהל) */}
      <Modal visible={quickEditOpen} transparent animationType="fade" onRequestClose={() => setQuickEditOpen(false)}>
        <View style={styles.veil}>
          <View style={styles.editCard}>
            <Text style={styles.editTitle}>עריכת מיקום וזמן המופע הבא</Text>
            <Text style={styles.fieldLabel}>מיקום</Text>
            <TextInput
              style={styles.input}
              value={quickLocation}
              onChangeText={setQuickLocation}
              placeholder="מועדון הופעות, תל אביב"
              placeholderTextColor="#999"
              accessibilityLabel="מיקום המופע הבא"
            />
            <Text style={styles.fieldLabel}>תאריך (DD/MM/YYYY)</Text>
            <TextInput
              style={styles.input}
              value={quickDate}
              onChangeText={setQuickDate}
              placeholder="18/06/2026"
              placeholderTextColor="#999"
              keyboardType="numbers-and-punctuation"
              accessibilityLabel="תאריך המופע הבא"
            />
            <Text style={styles.fieldLabel}>שעה (HH:MM)</Text>
            <TextInput
              style={styles.input}
              value={quickTime}
              onChangeText={setQuickTime}
              placeholder="20:30"
              placeholderTextColor="#999"
              keyboardType="numbers-and-punctuation"
              accessibilityLabel="שעת המופע הבא"
            />
            {!!quickError && <Text style={styles.errorText}>{quickError}</Text>}
            <TouchableOpacity style={styles.saveButton} onPress={saveQuickEdit} accessibilityRole="button">
              <Text style={styles.saveButtonText}>שמירה</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setQuickEditOpen(false)} accessibilityRole="button">
              <Text style={styles.cancelButtonText}>ביטול</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <MessageModal
        visible={message !== null}
        title={message ? message.title : ''}
        body={message ? message.body : ''}
        onClose={() => setMessage(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F4F4' },
  scrollContent: { padding: 20, paddingBottom: 50, maxWidth: 640, width: '100%', alignSelf: 'center' },
  welcomeText: { fontSize: 22, fontWeight: 'bold', color: '#1A1A1A', alignSelf: 'flex-end', marginBottom: 5 },
  logoContainer: { alignItems: 'center', marginBottom: 28, marginTop: 6 },
  logoImage: { width: Math.min(width * 0.62, 285), height: Math.min(width * 0.62, 285) * 1.02 },
  logoTitleText: { fontSize: 38, fontWeight: '900', color: '#1A1A1A', marginTop: 8, letterSpacing: 2 },
  logoSubtitleText: { fontSize: 18, color: '#444', fontWeight: 'bold', marginTop: 6, textAlign: 'center' },
  countdownCard: {
    backgroundColor: '#FFF', borderRadius: 15, padding: 20, marginBottom: 40,
    borderTopWidth: 5, borderTopColor: '#D32F2F', elevation: 4,
    shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, position: 'relative',
  },
  editShowButton: { position: 'absolute', top: 15, left: 15, zIndex: 10, padding: 8 },
  countdownTitle: { fontSize: 18, fontWeight: 'bold', color: '#1A1A1A', textAlign: 'center', marginBottom: 15 },
  soonText: { fontSize: 16, color: '#555', textAlign: 'center', lineHeight: 24 },
  timerBox: { backgroundColor: '#1A1A1A', borderRadius: 8, paddingVertical: 12, alignItems: 'center', marginBottom: 15 },
  timerText: { color: '#FFF', fontSize: 22, fontWeight: 'bold', letterSpacing: 1 },
  divider: { height: 1, backgroundColor: '#EEEEEE', marginBottom: 15 },
  locationText: { fontSize: 16, color: '#555', textAlign: 'center', marginBottom: 5 },
  showMetaRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', justifyContent: 'center', gap: 8 },
  showMetaText: { flexShrink: 1, alignItems: 'center' },
  pencilButton: {
    width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: '#D32F2F',
    justifyContent: 'center', alignItems: 'center', marginTop: 2,
  },
  pencilRowButton: {
    flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 6,
    marginTop: 14, paddingVertical: 8,
  },
  pencilRowText: { color: '#D32F2F', fontWeight: '800', fontSize: 15 },
  noteText: { fontSize: 14, color: '#777', textAlign: 'center', marginBottom: 5 },
  dateText: { fontSize: 16, color: '#D32F2F', textAlign: 'center', fontWeight: 'bold', marginBottom: 20 },
  calendarButton: { backgroundColor: '#D32F2F', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  calendarButtonText: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },
  ticketsButton: {
    borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 10,
    borderWidth: 2, borderColor: '#D32F2F',
  },
  ticketsButtonText: { color: '#D32F2F', fontSize: 18, fontWeight: 'bold' },
  sectionHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  sectionTitle: { fontSize: 22, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', marginBottom: 15 },
  addVideoButton: { padding: 5 },
  videoScrollWrap: { direction: 'ltr', marginBottom: 20 },
  videoScrollContainer: { flexDirection: 'row', paddingBottom: 10, paddingRight: 4 },
  videoHint: { fontSize: 14, color: '#666', fontWeight: '700', textAlign: 'center', marginBottom: 16 },
  deleteVideoText: { color: '#D32F2F', fontWeight: '800', textAlign: 'right', marginTop: 6 },
  roleBadge: {
    alignSelf: 'center', color: '#D32F2F', fontWeight: '900', fontSize: 15,
    marginTop: -6, marginBottom: 14, textAlign: 'center',
  },
  showTitle: { fontSize: 24, fontWeight: '900', color: '#1A1A1A', textAlign: 'center', marginBottom: 6 },
  ltrInput: { textAlign: 'left', writingDirection: 'ltr' },
  videoCard: {
    width: cardWidth, backgroundColor: '#FFF', borderRadius: 15, marginRight: 15,
    overflow: 'hidden', elevation: 3, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5,
  },
  videoPlaceholder: { height: 120, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center', gap: 6 },
  videoSoonText: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '600' },
  videoTextContainer: { padding: 10 },
  videoName: { fontSize: 18, fontWeight: '900', color: '#D32F2F', textAlign: 'right' },
  videoStyleText: { fontSize: 14, color: '#666', textAlign: 'right', marginTop: 2 },
  performanceCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', padding: 15, borderRadius: 15, marginBottom: 15, elevation: 2 },
  avatarCircle: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#1A1A1A', justifyContent: 'center', alignItems: 'center', marginLeft: 15 },
  avatarPhoto: { width: 50, height: 50, borderRadius: 25, marginLeft: 15, backgroundColor: '#EEE' },
  rsvpCard: {
    backgroundColor: '#FFF3E0', borderWidth: 1.5, borderColor: '#D32F2F',
    borderRadius: 16, padding: 16, marginBottom: 18,
  },
  rsvpTitle: { fontSize: 19, fontWeight: '900', color: '#1A1A1A', textAlign: 'right' },
  rsvpQuestion: { fontSize: 21, fontWeight: '900', color: '#D32F2F', textAlign: 'right', marginTop: 8 },
  rsvpText: { fontSize: 15.5, color: '#333', textAlign: 'right', lineHeight: 22, marginTop: 4 },
  rsvpButton: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 8,
    backgroundColor: '#FFF', borderWidth: 1.5, borderColor: '#D32F2F',
    borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, marginTop: 10,
  },
  rsvpButtonSelected: { backgroundColor: '#D32F2F' },
  rsvpButtonText: { fontSize: 16.5, fontWeight: '800', color: '#1A1A1A', textAlign: 'right', flex: 1 },
  rsvpButtonTextSelected: { color: '#FFF' },
  rsvpSaved: { fontSize: 14.5, fontWeight: '700', color: '#2E7D32', textAlign: 'right', marginTop: 10 },
  rsvpSummaryBox: {
    backgroundColor: '#FFF', borderRadius: 12, padding: 12, marginTop: 14,
  },
  rsvpSummaryTitle: { fontSize: 16, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', marginBottom: 4 },
  lineupEmpty: { fontSize: 16, color: '#666', textAlign: 'right', lineHeight: 23, marginBottom: 20 },
  performanceInfo: { flex: 1, alignItems: 'flex-end', marginRight: 10 },
  performanceName: { fontSize: 18, fontWeight: 'bold', color: '#1A1A1A', textAlign: 'right' },
  performanceStyle: { fontSize: 14, color: '#666', textAlign: 'right', marginTop: 4 },
  modalContainer: { flex: 1, backgroundColor: '#F4F4F4' },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#FFF',
    borderBottomWidth: 1, borderBottomColor: '#EEE',
  },
  closeButton: { padding: 6 },
  modalTitle: { fontSize: 18, fontWeight: '900', color: '#1A1A1A', flex: 1, textAlign: 'right' },
  videoPlayer: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000', marginTop: 20 },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  emptyText: { fontSize: 16, color: '#777', textAlign: 'center', marginTop: 14, lineHeight: 23 },
  veil: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  editCard: { width: '100%', maxWidth: 440, backgroundColor: '#FFF', borderRadius: 18, padding: 22 },
  editTitle: { fontSize: 20, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', marginBottom: 16 },
  fieldLabel: { fontSize: 14, fontWeight: '700', color: '#444', textAlign: 'right', marginBottom: 6 },
  input: {
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#CCC', borderRadius: 12,
    padding: 13, fontSize: 16, marginBottom: 14, textAlign: 'right',
  },
  errorText: { color: '#D32F2F', fontWeight: 'bold', textAlign: 'right', marginBottom: 12 },
  saveButton: { backgroundColor: '#D32F2F', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  saveButtonText: { color: '#FFF', fontSize: 17, fontWeight: 'bold' },
  cancelButton: { paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  cancelButtonText: { color: '#555', fontSize: 16, fontWeight: '600' },
});
