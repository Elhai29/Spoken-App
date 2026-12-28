import React, { useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Video, ResizeMode } from 'expo-av';

import { PARTICIPANTS } from './data';

export default function ParticipantsScreen() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return PARTICIPANTS;
    return PARTICIPANTS.filter(
      (p) => p.name.includes(q) || p.style.includes(q)
    );
  }, [query]);

  const renderParticipant = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => setSelected(item)}
      accessibilityRole="button"
      accessibilityLabel={`הגלריה של ${item.name}`}
    >
      <View style={styles.avatarCircle}>
        <MaterialCommunityIcons name="account-music" size={28} color="#FFF" />
      </View>
      <View style={styles.info}>
        <Text style={styles.name}>{item.name}</Text>
        <Text style={styles.style}>{item.style}</Text>
        <Text style={styles.count}>
          {item.videos.length > 0 ? `${item.videos.length} ביצועים בגלריה` : 'עדיין אין ביצועים בגלריה'}
        </Text>
      </View>
      <MaterialCommunityIcons name="chevron-left" size={24} color="#A0A0A0" />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.inner}>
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

        <FlatList
          data={filtered}
          renderItem={renderParticipant}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="account-search-outline" size={60} color="#CCCCCC" />
              <Text style={styles.emptyText}>לא נמצאו משתתפים שמתאימים לחיפוש.</Text>
            </View>
          }
        />
      </View>

      {/* גלריה אישית */}
      <Modal visible={selected !== null} animationType="slide" onRequestClose={() => setSelected(null)}>
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={() => setSelected(null)}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="חזרה לרשימת המשתתפים"
            >
              <MaterialCommunityIcons name="arrow-right" size={28} color="#1A1A1A" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>{selected ? `הגלריה של ${selected.name}` : ''}</Text>
          </View>

          {selected && selected.videos.length > 0 ? (
            <FlatList
              data={selected.videos}
              keyExtractor={(v) => v.id}
              contentContainerStyle={styles.videosList}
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
          ) : (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="movie-open-remove-outline" size={70} color="#CCCCCC" />
              <Text style={styles.emptyText}>אין עדיין ביצועים בגלריה זו.</Text>
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F4F4' },
  inner: { flex: 1, maxWidth: 640, width: '100%', alignSelf: 'center' },
  screenTitle: { fontSize: 26, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', margin: 20, marginTop: 30, marginBottom: 14 },
  searchBox: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 8,
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#DDD', borderRadius: 14,
    paddingHorizontal: 14, marginHorizontal: 20, marginBottom: 16, minHeight: 52,
  },
  searchInput: { flex: 1, fontSize: 16, textAlign: 'right', paddingVertical: 12 },
  listContent: { paddingHorizontal: 20, paddingBottom: 40 },
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF',
    padding: 15, borderRadius: 15, marginBottom: 15, elevation: 2,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4,
  },
  avatarCircle: {
    width: 50, height: 50, borderRadius: 25, backgroundColor: '#1A1A1A',
    justifyContent: 'center', alignItems: 'center', marginLeft: 15,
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
  videoCard: { backgroundColor: '#FFF', borderRadius: 15, padding: 14, marginBottom: 16, elevation: 2 },
  videoTitle: { fontSize: 17, fontWeight: '800', color: '#1A1A1A', textAlign: 'right', marginBottom: 10 },
  videoPlayer: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000', borderRadius: 10 },
  videoSoon: { alignItems: 'center', paddingVertical: 26, gap: 8 },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  emptyText: { fontSize: 16, color: '#777', textAlign: 'center', marginTop: 12 },
});
