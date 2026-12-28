import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Switch, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  OWNER_USERNAME, ROLE_LABELS, EDITABLE_PERMISSIONS, normalizePeople,
} from './lib/permissions';
import { apiEnabled, fetchUsers } from './lib/api';
import MessageModal from './components/MessageModal';

// מסך ניהול הרשאות — למחבר האפליקציה (מנהל־על) בלבד.
// אלחי רואה כאן את כל האנשים: מי שנרשם לאפליקציה, המשתתפים
// והמנהלים הנוכחיים, ומסמן במתג מי מהם מנהל ומה ההרשאות שלו.
export default function PermissionsScreen({
  userName, role, managers, participants = [], onAddManager, onRemoveManager,
  onSetPersonPermissions,
}) {
  const [newManager, setNewManager] = useState('');
  // לשונית ההרשאות פתוחה למחבר האפליקציה בלבד, גם אם מגיעים אליה בדרך אחרת.
  if (role !== 'owner') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.inner}>
          <Text style={styles.screenTitle}>ניהול הרשאות 🔐</Text>
          <Text style={styles.note}>
            הלשונית הזו פתוחה למחבר האפליקציה בלבד.
            את ההרשאות שלך אפשר לראות מתחת לשם שלך במסך הבית וב״החשבון שלי״.
          </Text>
        </View>
      </SafeAreaView>
    );
  }
  const [query, setQuery] = useState('');
  const [registered, setRegistered] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(null);
  const people = normalizePeople(managers);

  // כל האנשים הרשומים: מהשרת כשמחובר, אחרת מהמכשיר הזה.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (apiEnabled()) {
          const data = await fetchUsers();
          if (!cancelled && Array.isArray(data.users)) {
            setRegistered(data.users.map((u) => u.username));
          }
          return;
        }
        const raw = await AsyncStorage.getItem('spoken-local-users');
        const users = raw ? JSON.parse(raw) : {};
        if (!cancelled) setRegistered(Object.keys(users));
      } catch (e) {}
    })();
    return () => { cancelled = true; };
  }, []);

  // איחוד כל האנשים: נרשמים + משתתפים + מנהלים קיימים.
  const allPeople = useMemo(() => {
    const byUsername = new Map();
    const ensure = (username) => {
      const name = String(username || '').trim();
      if (!name) return null;
      if (!byUsername.has(name)) {
        byUsername.set(name, {
          username: name, isRegistered: false, isParticipant: false,
          participantName: null, photoUri: null, inNextShow: false,
        });
      }
      return byUsername.get(name);
    };
    registered.forEach((username) => {
      const person = ensure(username);
      if (person) person.isRegistered = true;
    });
    participants.forEach((p) => {
      const person = ensure(p.username || p.name);
      if (person) {
        person.isParticipant = true;
        person.participantName = p.name;
        person.photoUri = p.photoUri || null;
        person.inNextShow = p.inNextShow === true;
      }
    });
    Object.keys(people).forEach((username) => ensure(username));
    const list = [...byUsername.values()].filter((p) => p.username !== OWNER_USERNAME);
    list.sort((a, b) => {
      const aManager = people[a.username] ? 0 : 1;
      const bManager = people[b.username] ? 0 : 1;
      if (aManager !== bManager) return aManager - bManager;
      return a.username.localeCompare(b.username, 'he');
    });
    return list;
  }, [registered, participants, managers]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return allPeople;
    return allPeople.filter(
      (p) => p.username.includes(q) || (p.participantName || '').includes(q)
    );
  }, [query, allPeople]);

  const managerCount = Object.keys(people).length;

  const toggleManager = async (username, makeManager) => {
    const result = makeManager
      ? await onAddManager(username)
      : await onRemoveManager(username);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError('');
    setMessage(makeManager
      ? {
        title: `${username} הוא עכשיו מנהל ✅`,
        body: 'קבע למטה בדיוק אילו הרשאות יהיו לו. הוא לא מקבל את הרשאות־העל שלך.',
      }
      : { title: 'ההרשאה הוסרה', body: `${username} אינו מנהל יותר.` });
  };

  const addByUsername = async () => {
    const result = await onAddManager(newManager);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError('');
    setNewManager('');
    setMessage({
      title: 'המנהל נוסף ✅',
      body: `${result.username} הוא עכשיו מנהל ומופיע ברשימת כל האנשים למעלה. כדי שזה יעבוד, עליו להירשם/להתחבר עם שם המשתמש הזה בדיוק.`,
    });
  };

  const toggle = async (username, key, value) => {
    const result = await onSetPersonPermissions(username, { [key]: value });
    if (!result.ok) setError(result.error);
    else setError('');
  };

  const personBadges = (person) => {
    const badges = [];
    if (people[person.username]) badges.push(ROLE_LABELS.manager);
    if (person.isRegistered) badges.push('נרשם לאפליקציה');
    if (person.isParticipant) badges.push('משתתף');
    if (person.inNextShow) badges.push('במופע הקרוב 🎤');
    if (!person.isRegistered && !person.isParticipant) badges.push('עדיין לא נרשם');
    return badges.join(' · ');
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.inner}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.screenTitle}>ניהול הרשאות 🔐</Text>
        <Text style={styles.note}>
          אתה מחובר כ{userName} — {ROLE_LABELS.owner}. כאן רואים את כל האנשים
          ומסמנים במתג מי מנהל. רק לך יש את כל ההרשאות, כולל מינוי והסרה של מנהלים.
        </Text>

        <View style={styles.card}>
          <View style={styles.row}>
            <MaterialCommunityIcons name="crown" size={28} color="#D32F2F" />
            <View style={styles.info}>
              <Text style={styles.name}>{OWNER_USERNAME}</Text>
              <Text style={styles.role}>{ROLE_LABELS.owner} · כל ההרשאות, תמיד</Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>
          כל האנשים ({allPeople.length}) · מנהלים: {managerCount}
        </Text>

        <View style={styles.searchBox}>
          <MaterialCommunityIcons name="magnify" size={22} color="#888" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="חיפוש אדם…"
            placeholderTextColor="#999"
            accessibilityLabel="חיפוש אדם"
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

        {!!error && <Text style={styles.error}>{error}</Text>}

        {filtered.length === 0 ? (
          <Text style={styles.empty}>
            {allPeople.length === 0
              ? 'עדיין אין אנשים נוספים. כשמישהו יירשם לאפליקציה או יתווסף כמשתתף, הוא יופיע כאן.'
              : 'לא נמצאו אנשים שמתאימים לחיפוש.'}
          </Text>
        ) : (
          filtered.map((person) => {
            const isManager = !!people[person.username];
            return (
              <View key={person.username} style={styles.card}>
                <View style={styles.row}>
                  {person.photoUri ? (
                    <Image
                      source={{ uri: person.photoUri }}
                      style={styles.avatar}
                      accessibilityLabel={`תמונת הפרופיל של ${person.username}`}
                    />
                  ) : (
                    <MaterialCommunityIcons
                      name={isManager ? 'shield-account' : 'account-circle-outline'}
                      size={30}
                      color={isManager ? '#D32F2F' : '#1A1A1A'}
                    />
                  )}
                  <View style={styles.info}>
                    <Text style={styles.name}>
                      {person.participantName && person.participantName !== person.username
                        ? `${person.participantName} (${person.username})`
                        : person.username}
                    </Text>
                    <Text style={styles.role}>{personBadges(person)}</Text>
                  </View>
                  <View style={styles.managerToggle}>
                    <Switch
                      value={isManager}
                      onValueChange={(value) => toggleManager(person.username, value)}
                      trackColor={{ false: '#CCC', true: '#D32F2F' }}
                      accessibilityLabel={`סימון ${person.username} כמנהל`}
                    />
                    <Text style={styles.managerToggleText}>מנהל</Text>
                  </View>
                </View>

                {isManager && (
                  <View style={styles.permsBox}>
                    <Text style={styles.permsTitle}>מה {person.username} יכול לנהל:</Text>
                    {EDITABLE_PERMISSIONS.map(({ key, label }) => (
                      <View key={key} style={styles.permRow}>
                        <Switch
                          value={people[person.username][key] === true}
                          onValueChange={(value) => toggle(person.username, key, value)}
                          trackColor={{ false: '#CCC', true: '#D32F2F' }}
                          accessibilityLabel={`${label} עבור ${person.username}`}
                        />
                        <Text style={styles.permLabel}>{label}</Text>
                      </View>
                    ))}
                    <Text style={styles.permNote}>
                      מנהל עם ״עריכת מופע״ רואה את עיפרון עריכת המיקום והזמן במסך הבית.
                      משתמשים רגילים ואורחים לא רואים אותו.
                    </Text>
                  </View>
                )}
              </View>
            );
          })
        )}

        <Text style={styles.sectionTitle}>הוספת מנהל לפי שם משתמש</Text>
        <Text style={styles.note}>
          למי שעדיין לא נרשם ולא משתתף: הזן את שם המשתמש המדויק שהוא יירשם איתו,
          והוא יופיע ברשימת כל האנשים למעלה כמנהל.
        </Text>
        <TextInput
          style={styles.input}
          value={newManager}
          onChangeText={setNewManager}
          placeholder="שם המשתמש של המנהל"
          placeholderTextColor="#999"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="שם משתמש של מנהל חדש"
        />
        <TouchableOpacity
          style={styles.addButton}
          onPress={addByUsername}
          accessibilityRole="button"
          accessibilityLabel="הוספת מנהל"
        >
          <Text style={styles.addButtonText}>הוספת מנהל</Text>
        </TouchableOpacity>
      </ScrollView>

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
  inner: {
    maxWidth: 640, width: '100%', alignSelf: 'center',
    paddingHorizontal: 20, paddingBottom: 40,
  },
  screenTitle: { fontSize: 26, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', marginTop: 30, marginBottom: 10 },
  note: { fontSize: 15, color: '#555', textAlign: 'right', lineHeight: 22, marginBottom: 14 },
  sectionTitle: { fontSize: 20, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', marginTop: 18, marginBottom: 12 },
  searchBox: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 8,
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#DDD', borderRadius: 14,
    paddingHorizontal: 14, marginBottom: 14, minHeight: 52,
  },
  searchInput: { flex: 1, fontSize: 16, textAlign: 'right', paddingVertical: 12 },
  card: {
    backgroundColor: '#FFF', borderRadius: 15, padding: 15, marginBottom: 12,
    elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4,
  },
  row: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EEE' },
  info: { flex: 1, alignItems: 'flex-end' },
  name: { fontSize: 17.5, fontWeight: '800', color: '#1A1A1A', textAlign: 'right' },
  role: { fontSize: 13.5, color: '#666', textAlign: 'right', marginTop: 3 },
  managerToggle: { alignItems: 'center' },
  managerToggleText: { fontSize: 12.5, fontWeight: '800', color: '#1A1A1A', marginTop: 2 },
  permsBox: {
    borderTopWidth: 1, borderTopColor: '#EEE', marginTop: 12, paddingTop: 10,
  },
  permsTitle: { fontSize: 15.5, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', marginBottom: 4 },
  permRow: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 10, paddingVertical: 6,
  },
  permLabel: { fontSize: 15.5, color: '#1A1A1A', textAlign: 'right', flex: 1 },
  permNote: { fontSize: 13, color: '#777', textAlign: 'right', lineHeight: 19, marginTop: 8 },
  empty: { fontSize: 15.5, color: '#666', textAlign: 'right', lineHeight: 22, marginBottom: 12 },
  error: { color: '#D32F2F', fontWeight: 'bold', textAlign: 'right', marginBottom: 12 },
  input: {
    borderWidth: 1, borderColor: '#CCC', borderRadius: 12, padding: 12,
    fontSize: 16, marginBottom: 10, textAlign: 'right', backgroundColor: '#FFF',
  },
  addButton: { backgroundColor: '#D32F2F', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  addButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
});
