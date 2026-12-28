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

import { APP_NAME, APP_SLOGAN, NEXT_SHOW, PARTICIPANTS } from './data';
import { countdownText, formatShowDate, isShowPast, validateShowInput, showDateToInputs } from './lib/show';
import MessageModal from './components/MessageModal';

const { width } = Dimensions.get('window');
const cardWidth = Math.min(width * 0.45, 220);

export default function HomeScreen({ userName, isAdmin }) {
  const [show, setShow] = useState(NEXT_SHOW);
  const [timeLeft, setTimeLeft] = useState(() => countdownText(NEXT_SHOW.dateISO));
  const [localVideos, setLocalVideos] = useState([]);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editError, setEditError] = useState('');
  const [isPicking, setIsPicking] = useState(false);
  const [message, setMessage] = useState(null);

  const showPast = isShowPast(show.dateISO);

  // ספירה לאחור שמתעדכנת כל שנייה ומתחילה מיד (לא "מחשב זמן...").
  useEffect(() => {
    setTimeLeft(countdownText(show.dateISO));
    const interval = setInterval(() => setTimeLeft(countdownText(show.dateISO)), 1000);
    return () => clearInterval(interval);
  }, [show.dateISO]);

  const videos = useMemo(() => {
    const fromParticipants = PARTICIPANTS.flatMap((p) =>
      p.videos.map((v) => ({ ...v, ownerName: p.name }))
    );
    return [...localVideos, ...fromParticipants];
  }, [localVideos]);

  const openEditShow = () => {
    const inputs = showDateToInputs(show.dateISO);
    setEditDate(inputs.dateStr);
    setEditTime(inputs.timeStr);
    setEditLocation(show.location);
    setEditError('');
    setEditOpen(true);
  };

  const saveEditShow = () => {
    const result = validateShowInput(editDate, editTime, editLocation);
    if (!result.ok) {
      setEditError(result.error);
      return;
    }
    setShow((prev) => ({ ...prev, dateISO: result.dateISO, location: result.location }));
    setEditOpen(false);
    setMessage({
      title: 'המופע עודכן ✅',
      body: 'התאריך והמיקום עודכנו במסך הזה. כדי שהעדכון יופיע אצל כל המשתמשים, יש לעדכן גם את NEXT_SHOW בקובץ data.js ולפרסם גרסה חדשה (עד שיוקם שרת).',
    });
  };

  const addVideoFromGallery = async () => {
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
        setLocalVideos((prev) => [
          { id: `local-${Date.now()}`, title: 'ביצוע חדש', ownerName: userName || 'אורח', url: result.assets[0].uri },
          ...prev,
        ]);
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
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.welcomeText}>{userName ? `היי ${userName} 👋` : 'ברוכים הבאים 👋'}</Text>

        <View style={styles.logoContainer}>
          <Image
            source={require('./assets/logo.jpeg')}
            style={styles.logoImage}
            resizeMode="contain"
            accessibilityLabel="הלוגו של spoken IL"
          />
          <Text style={styles.logoTitleText}>{APP_NAME}</Text>
          <Text style={styles.logoSubtitleText}>{APP_SLOGAN}</Text>
        </View>

        <View style={styles.countdownCard}>
          {isAdmin && (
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
            </>
          ) : (
            <>
              <Text style={styles.countdownTitle}>המופע הבא מתחיל בעוד: ⌛</Text>
              <View style={styles.timerBox}>
                <Text style={styles.timerText}>{timeLeft || 'המופע מתחיל!'}</Text>
              </View>
              <View style={styles.divider} />
              <Text style={styles.locationText}>📍 {show.location}</Text>
              {!!show.note && <Text style={styles.noteText}>💡 {show.note}</Text>}
              <Text style={styles.dateText}>📅 {formatShowDate(show.dateISO)}</Text>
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
          {isAdmin && (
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

        <FlatList
          data={videos}
          renderItem={renderVideo}
          keyExtractor={(item) => item.id}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.videoScrollContainer}
          style={{ marginBottom: 20 }}
          ListEmptyComponent={<Text style={styles.emptyText}>עדיין אין ביצועים להצגה.</Text>}
        />

        <Text style={styles.sectionTitle}>משתתפי המופע הקרוב 🎤</Text>
        {PARTICIPANTS.map((item) => (
          <View key={item.id} style={styles.performanceCard}>
            <View style={styles.avatarCircle}>
              <MaterialCommunityIcons name="account-music" size={28} color="#FFF" />
            </View>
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
            <Text style={styles.editTitle}>עריכת המופע הבא</Text>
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
  logoContainer: { alignItems: 'center', marginBottom: 35, marginTop: 10 },
  logoImage: { width: Math.min(width * 0.45, 240), height: 130 },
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
  videoScrollContainer: { flexDirection: 'row-reverse', paddingBottom: 10 },
  videoCard: {
    width: cardWidth, backgroundColor: '#FFF', borderRadius: 15, marginLeft: 15,
    overflow: 'hidden', elevation: 3, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5,
  },
  videoPlaceholder: { height: 120, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center', gap: 6 },
  videoSoonText: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '600' },
  videoTextContainer: { padding: 10 },
  videoName: { fontSize: 18, fontWeight: '900', color: '#D32F2F', textAlign: 'right' },
  videoStyleText: { fontSize: 14, color: '#666', textAlign: 'right', marginTop: 2 },
  performanceCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', padding: 15, borderRadius: 15, marginBottom: 15, elevation: 2 },
  avatarCircle: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#1A1A1A', justifyContent: 'center', alignItems: 'center', marginLeft: 15 },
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
