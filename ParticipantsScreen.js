import React, { useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList, ScrollView, TouchableOpacity, Modal, TextInput,
  Image, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Video, ResizeMode } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';

import { createParticipant, isOwnParticipant, normalizeParticipants } from './lib/participants';
import MessageModal from './components/MessageModal';

function Avatar({ participant, size = 50 }) {
  if (participant.photoUri) {
    return (
      <Image
        source={{ uri: participant.photoUri }}
        style={{
          width: size, height: size, borderRadius: size / 2, marginLeft: 15,
          backgroundColor: '#EEE',
        }}
        accessibilityLabel={`תמונת הפרופיל של ${participant.name}`}
      />
    );
  }
  return (
    <View
      style={{
        width: size, height: size, borderRadius: size / 2, backgroundColor: '#1A1A1A',
        justifyContent: 'center', alignItems: 'center', marginLeft: 15,
      }}
    >
      <MaterialCommunityIcons name="account-music" size={size * 0.56} color="#FFF" />
    </View>
  );
}

export default function ParticipantsScreen({
  participants = [],
  userName,
  canEdit,
  canDelete,
  onUpdateParticipants,
  onUpdateOwnParticipant,
}) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [newName, setNewName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newStyle, setNewStyle] = useState('');
  const [newInNextShow, setNewInNextShow] = useState(false);
  const [formError, setFormError] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const people = useMemo(() => normalizeParticipants(participants), [participants]);
  const selected = people.find((p) => p.id === selectedId) || null;
  const selectedIsOwn = selected ? isOwnParticipant(userName, selected) : false;
  const canManageSelected = selectedIsOwn || canEdit;

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return people;
    return people.filter((p) => p.name.includes(q) || p.style.includes(q));
  }, [query, people]);

  const addParticipant = async () => {
    if (!canEdit) { setFormError('רק מחבר האפליקציה או מנהל יכולים להוסיף משתתפים.'); return; }
    const name = newName.trim();
    if (name.length < 2) { setFormError('יש להזין שם משתתף.'); return; }
    const username = newUsername.trim() || name;
    if (people.some((p) => p.username === username)) {
      setFormError(`שם המשתמש ${username} כבר שייך למשתתף אחר.`);
      return;
    }
    // כל משתתף חדש נוצר עם מקום לתמונת פרופיל וסרטונים משלו,
    // ועם סימון אם הוא מופיע במופע הקרוב.
    const participant = createParticipant({
      name,
      username,
      style: newStyle,
      inNextShow: newInNextShow,
    });
    if (await onUpdateParticipants([...people, participant])) {
      setNewName(''); setNewUsername(''); setNewStyle('');
      setNewInNextShow(false); setFormError('');
      setMessage({
        title: `${name} נוסף 🎤`,
        body: `כדי ש${name} יוכל לשים תמונת פרופיל ולהוסיף סרטונים משלו, עליו להירשם ולהתחבר עם שם המשתמש ${username}.`,
      });
    } else {
      setFormError('אין לך הרשאה להוסיף משתתפים.');
    }
  };

  const deleteParticipant = async (item) => {
    if (!canDelete) return;
    await onUpdateParticipants(people.filter((x) => x.id !== item.id));
  };

  const toggleNextShow = async (item) => {
    if (!canEdit) return;
    await onUpdateParticipants(
      people.map((p) => (p.id === item.id ? { ...p, inNextShow: !p.inNextShow } : p))
    );
  };

  // שמירת תמונה/סרטונים: משתתף לעצמו, מנהל לכל אחד.
  const saveOwnPatch = async (participant, patch) => {
    if (isOwnParticipant(userName, participant) && onUpdateOwnParticipant) {
      return onUpdateOwnParticipant(participant.id, patch);
    }
    if (canEdit) {
      return onUpdateParticipants(
        people.map((p) => (p.id === participant.id ? { ...p, ...patch } : p))
      );
    }
    return false;
  };

  const pickProfilePhoto = async () => {
    if (!selected || !canManageSelected) return;
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        setMessage({ title: 'הרשאה נדחתה', body: 'יש לאשר גישה לגלריה כדי לבחור תמונת פרופיל.' });
        return;
      }
      setBusy(true);
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const ok = await saveOwnPatch(selected, { photoUri: result.assets[0].uri });
        setMessage(ok
          ? { title: 'תמונת הפרופיל עודכנה 📸', body: 'התמונה מופיעה עכשיו ליד השם ברשימת המשתתפים ובמופע הקרוב.' }
          : { title: 'אין הרשאה', body: 'אפשר לעדכן תמונת פרופיל רק לעצמך, כשאתה מחובר עם שם המשתמש שלך.' });
      }
    } catch (e) {
      setMessage({ title: 'תקלה', body: 'לא הצלחנו לפתוח את הגלריה. נסו שוב.' });
    } finally {
      setBusy(false);
    }
  };

  const addOwnVideo = async () => {
    if (!selected || !canManageSelected) return;
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        setMessage({ title: 'הרשאה נדחתה', body: 'יש לאשר גישה לגלריה כדי לבחור סרטון.' });
        return;
      }
      setBusy(true);
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsEditing: true,
        quality: 1,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const video = {
          id: `v-${Date.now()}`,
          title: videoTitle.trim() || 'ביצוע חדש',
          url: result.assets[0].uri,
        };
        const ok = await saveOwnPatch(selected, { videos: [video, ...selected.videos] });
        if (ok) setVideoTitle('');
        setMessage(ok
          ? { title: 'הסרטון נוסף 🎬', body: 'הסרטון מופיע עכשיו בגלריה האישית במכשיר הזה. פרסום לכל המשתמשים יתאפשר כשיוקם שרת אחסון.' }
          : { title: 'אין הרשאה', body: 'אפשר להוסיף סרטונים רק לגלריה של עצמך, כשאתה מחובר עם שם המשתמש שלך.' });
      }
    } catch (e) {
      setMessage({ title: 'תקלה', body: 'לא הצלחנו לפתוח את הגלריה. נסו שוב.' });
    } finally {
      setBusy(false);
    }
  };

  const renderParticipant = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => setSelectedId(item.id)}
      accessibilityRole="button"
      accessibilityLabel={`הגלריה של ${item.name}`}
    >
      <Avatar participant={item} />
      <View style={styles.info}>
        <Text style={styles.name}>{item.name}</Text>
        <Text style={styles.style}>{item.style}</Text>
        <Text style={styles.count}>
          {item.videos.length > 0 ? `${item.videos.length} ביצועים בגלריה` : 'עדיין אין ביצועים בגלריה'}
          {item.inNextShow ? ' · במופע הקרוב 🎤' : ''}
        </Text>
      </View>
      <MaterialCommunityIcons name="chevron-left" size={24} color="#A0A0A0" />
      {canDelete && (
        <TouchableOpacity
          onPress={() => deleteParticipant(item)}
          accessibilityRole="button"
          accessibilityLabel={`מחיקת המשתתף ${item.name}`}
          style={styles.deleteBtn}
        >
          <MaterialCommunityIcons name="trash-can-outline" size={22} color="#D32F2F" />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* דף אחד שלם שגולל יחד: כותרת, חיפוש, הוספה ומשתתפים.
          אין גלילה נפרדת לרשימת המשתתפים; לחיפוש יש שורת חיפוש. */}
      <ScrollView
        style={styles.pageScroll}
        contentContainerStyle={styles.inner}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.screenTitle}>כל המשתתפים 🎤</Text>

        <View style={styles.searchBox}>
          <MaterialCommunityIcons name="magnify" size={22} color="#888" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="חיפוש משתתף או סגנון…"
            placeholderTextColor="#999"
            accessibilityLabel="חיפוש משתתפים"
            returnKeyType="search"
          />
          {!!query && (
            <TouchableOpacity
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel="ניקוי החיפוש"
            >
              <MaterialCommunityIcons name="close-circle" size={22} color="#AAA" />
            </TouchableOpacity>
          )}
        </View>

        {canEdit && (
          <View style={styles.addBox}>
            <Text style={styles.addTitle}>הוספת משתתף</Text>
            <TextInput
              style={styles.addInput}
              value={newName}
              onChangeText={setNewName}
              placeholder="שם המשתתף"
              placeholderTextColor="#999"
              accessibilityLabel="שם משתתף חדש"
            />
            <TextInput
              style={styles.addInput}
              value={newUsername}
              onChangeText={setNewUsername}
              placeholder="שם משתמש להתחברות (אם ריק — כמו השם)"
              placeholderTextColor="#999"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="שם המשתמש של המשתתף"
            />
            <TextInput
              style={styles.addInput}
              value={newStyle}
              onChangeText={setNewStyle}
              placeholder="סגנון (למשל: ספוקן וורד)"
              placeholderTextColor="#999"
              accessibilityLabel="סגנון המשתתף"
            />
            <TouchableOpacity
              style={styles.checkRow}
              onPress={() => setNewInNextShow(!newInNextShow)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: newInNextShow }}
              accessibilityLabel="המשתתף מופיע במופע הקרוב"
            >
              <MaterialCommunityIcons
                name={newInNextShow ? 'checkbox-marked' : 'checkbox-blank-outline'}
                size={26}
                color="#D32F2F"
              />
              <Text style={styles.checkText}>מופיע במופע הקרוב (יוצג במסך הבית)</Text>
            </TouchableOpacity>
            {!!formError && <Text style={styles.formError}>{formError}</Text>}
            <TouchableOpacity style={styles.addButton} onPress={addParticipant} accessibilityRole="button">
              <Text style={styles.addButtonText}>הוספה</Text>
            </TouchableOpacity>
            <Text style={styles.addHint}>
              כל משתתף חדש מקבל גישה לתמונת פרופיל ולהוספת סרטונים משלו,
              כשהוא מתחבר עם שם המשתמש שלו.
            </Text>
          </View>
        )}

        <View style={styles.listContent}>
          {filtered.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="account-search-outline" size={60} color="#CCCCCC" />
              <Text style={styles.emptyText}>לא נמצאו משתתפים שמתאימים לחיפוש.</Text>
            </View>
          ) : (
            filtered.map((item) => (
              <View key={item.id}>{renderParticipant({ item })}</View>
            ))
          )}
        </View>
      </ScrollView>

      {/* גלריה אישית */}
      <Modal visible={selected !== null} animationType="slide" onRequestClose={() => setSelectedId(null)}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={() => setSelectedId(null)}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="חזרה לרשימת המשתתפים"
            >
              <MaterialCommunityIcons name="arrow-right" size={28} color="#1A1A1A" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>{selected ? `הגלריה של ${selected.name}` : ''}</Text>
          </View>

          {selected && (
            <FlatList
              data={selected.videos}
              keyExtractor={(v) => v.id}
              contentContainerStyle={styles.videosList}
              ListHeaderComponent={
                <View>
                  <View style={styles.profileHeader}>
                    <Avatar participant={selected} size={84} />
                    <View style={styles.profileInfo}>
                      <Text style={styles.profileName}>{selected.name}</Text>
                      <Text style={styles.style}>{selected.style}</Text>
                      <Text style={styles.count}>
                        {selected.inNextShow ? 'מופיע במופע הקרוב 🎤' : 'לא ברשימת המופע הקרוב'}
                      </Text>
                    </View>
                  </View>

                  {canManageSelected ? (
                    <View style={styles.ownActions}>
                      <TouchableOpacity
                        style={styles.ownButton}
                        onPress={pickProfilePhoto}
                        disabled={busy}
                        accessibilityRole="button"
                        accessibilityLabel="בחירת תמונת פרופיל"
                      >
                        <MaterialCommunityIcons name="camera-plus-outline" size={22} color="#FFF" />
                        <Text style={styles.ownButtonText}>
                          {selected.photoUri ? 'החלפת תמונת פרופיל' : 'תמונת פרופיל'}
                        </Text>
                      </TouchableOpacity>

                      <TextInput
                        style={styles.addInput}
                        value={videoTitle}
                        onChangeText={setVideoTitle}
                        placeholder="שם הסרטון (למשל: מילים ברוח)"
                        placeholderTextColor="#999"
                        accessibilityLabel="שם הסרטון החדש"
                      />
                      <TouchableOpacity
                        style={[styles.ownButton, styles.videoButton]}
                        onPress={addOwnVideo}
                        disabled={busy}
                        accessibilityRole="button"
                        accessibilityLabel="הוספת סרטון שלי"
                      >
                        {busy ? (
                          <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                          <MaterialCommunityIcons name="video-plus-outline" size={22} color="#FFF" />
                        )}
                        <Text style={styles.ownButtonText}>הוספת סרטון שלי</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    !userName && (
                      <Text style={styles.loginHint}>
                        זה אתה? התחבר עם שם המשתמש {selected.username} כדי לשים תמונת פרופיל ולהוסיף סרטונים משלך.
                      </Text>
                    )
                  )}

                  {canEdit && (
                    <TouchableOpacity
                      style={styles.checkRow}
                      onPress={() => toggleNextShow(selected)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected.inNextShow }}
                      accessibilityLabel="המשתתף מופיע במופע הקרוב"
                    >
                      <MaterialCommunityIcons
                        name={selected.inNextShow ? 'checkbox-marked' : 'checkbox-blank-outline'}
                        size={26}
                        color="#D32F2F"
                      />
                      <Text style={styles.checkText}>מופיע במופע הקרוב (יוצג במסך הבית)</Text>
                    </TouchableOpacity>
                  )}
                </View>
              }
              ListEmptyComponent={
                <View style={styles.emptyState}>
                  <MaterialCommunityIcons name="movie-open-remove-outline" size={70} color="#CCCCCC" />
                  <Text style={styles.emptyText}>אין עדיין ביצועים בגלריה זו.</Text>
                </View>
              }
              renderItem={({ item }) => (
                <View style={styles.videoCard}>
                  <Text style={styles.videoTitle}>🎬 {item.title}</Text>
                  {item.url ? (
                    <Video
                      source={{ uri: item.url }}
                      style={styles.videoPlayer}
                      useNativeControls
                      resizeMode={ResizeMode.CONTAIN}
                      isLooping={false}
                    />
                  ) : (
                    <View style={styles.videoSoon}>
                      <MaterialCommunityIcons name="movie-open-outline" size={44} color="#CCCCCC" />
                      <Text style={styles.emptyText}>הסרטון יעלה בקרוב</Text>
                    </View>
                  )}
                </View>
              )}
            />
          )}
        </SafeAreaView>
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
  pageScroll: { flex: 1 },
  inner: { maxWidth: 640, width: '100%', alignSelf: 'center', paddingBottom: 24 },
  screenTitle: { fontSize: 26, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', margin: 20, marginTop: 30, marginBottom: 14 },
  searchBox: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 8,
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#DDD', borderRadius: 14,
    paddingHorizontal: 14, marginHorizontal: 20, marginBottom: 16, minHeight: 52,
  },
  searchInput: { flex: 1, fontSize: 16, textAlign: 'right', paddingVertical: 12 },
  listContent: { paddingHorizontal: 20, paddingBottom: 40 },
  addBox: {
    backgroundColor: '#FFF', borderRadius: 15, padding: 15, marginHorizontal: 20,
    marginBottom: 16, elevation: 2,
  },
  addTitle: { fontSize: 17, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', marginBottom: 10 },
  addInput: {
    borderWidth: 1, borderColor: '#CCC', borderRadius: 12, padding: 12,
    fontSize: 16, marginBottom: 10, textAlign: 'right', backgroundColor: '#FFF',
  },
  addHint: { fontSize: 13.5, color: '#666', textAlign: 'right', lineHeight: 20, marginTop: 10 },
  checkRow: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 8,
    paddingVertical: 8, marginBottom: 6,
  },
  checkText: { fontSize: 15.5, fontWeight: '700', color: '#1A1A1A', textAlign: 'right', flex: 1 },
  formError: { color: '#D32F2F', fontWeight: 'bold', textAlign: 'right', marginBottom: 10 },
  addButton: { backgroundColor: '#D32F2F', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  addButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  deleteBtn: { padding: 6 },
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF',
    padding: 15, borderRadius: 15, marginBottom: 15, elevation: 2,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4,
  },
  info: { flex: 1, alignItems: 'flex-end', marginRight: 10 },
  name: { fontSize: 18, fontWeight: 'bold', color: '#1A1A1A', textAlign: 'right' },
  style: { fontSize: 14, color: '#666', textAlign: 'right', marginTop: 4 },
  count: { fontSize: 13, color: '#D32F2F', textAlign: 'right', marginTop: 4, fontWeight: '600' },
  modalContainer: { flex: 1, backgroundColor: '#F4F4F4' },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#FFF',
    borderBottomWidth: 1, borderBottomColor: '#EEE',
  },
  closeButton: { padding: 6 },
  modalTitle: { fontSize: 19, fontWeight: '900', color: '#1A1A1A', flex: 1, textAlign: 'right' },
  videosList: { padding: 20, maxWidth: 640, width: '100%', alignSelf: 'center' },
  profileHeader: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF',
    borderRadius: 15, padding: 16, marginBottom: 14, elevation: 2,
  },
  profileInfo: { flex: 1, alignItems: 'flex-end', marginRight: 10 },
  profileName: { fontSize: 22, fontWeight: '900', color: '#1A1A1A', textAlign: 'right' },
  ownActions: { marginBottom: 8 },
  ownButton: {
    flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#1A1A1A', borderRadius: 12, paddingVertical: 13, marginBottom: 10,
  },
  videoButton: { backgroundColor: '#D32F2F' },
  ownButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  loginHint: {
    fontSize: 14.5, color: '#555', textAlign: 'right', lineHeight: 21,
    backgroundColor: '#FFF', borderRadius: 12, padding: 13, marginBottom: 12,
  },
  videoCard: { backgroundColor: '#FFF', borderRadius: 15, padding: 14, marginBottom: 16, elevation: 2 },
  videoTitle: { fontSize: 17, fontWeight: '800', color: '#1A1A1A', textAlign: 'right', marginBottom: 10 },
  videoPlayer: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000', borderRadius: 10 },
  videoSoon: { alignItems: 'center', paddingVertical: 26, gap: 8 },
  emptyState: { justifyContent: 'center', alignItems: 'center', padding: 30 },
  emptyText: { fontSize: 16, color: '#777', textAlign: 'center', marginTop: 12 },
});
