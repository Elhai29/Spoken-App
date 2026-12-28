import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  OWNER_USERNAME, ROLE_LABELS, EDITABLE_PERMISSIONS, normalizePeople,
} from './lib/permissions';
import MessageModal from './components/MessageModal';

// מסך ניהול הרשאות — למחבר האפליקציה (מנהל־על) בלבד.
// אלחי מגדיר כאן את ההרשאות של כל אדם. כל המנהלים רואים את
// עיפרון עריכת המופע אם יש להם הרשאת עריכת מופע; משתמשים
// רגילים ואורחים לא רואים אותו.
export default function PermissionsScreen({
  userName, managers, onAddManager, onRemoveManager, onSetPersonPermissions,
}) {
  const [newManager, setNewManager] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState(null);
  const people = normalizePeople(managers);
  const usernames = Object.keys(people);

  const add = async () => {
    const result = await onAddManager(newManager);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError('');
    setNewManager('');
    setMessage({
      title: 'המנהל נוסף ✅',
      body: `${result.username} הוא עכשיו מנהל. קבע למטה בדיוק אילו הרשאות יהיו לו. כדי שזה יעבוד, עליו להירשם/להתחבר עם שם המשתמש הזה בדיוק.`,
    });
  };

  const remove = async (username) => {
    const result = await onRemoveManager(username);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError('');
    setMessage({ title: 'ההרשאה הוסרה', body: `${username} אינו מנהל יותר.` });
  };

  const toggle = async (username, key, value) => {
    const result = await onSetPersonPermissions(username, { [key]: value });
    if (!result.ok) setError(result.error);
    else setError('');
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.inner}>
        <Text style={styles.screenTitle}>ניהול הרשאות 🔐</Text>
        <Text style={styles.note}>
          אתה מחובר כ{userName} — {ROLE_LABELS.owner}. אתה מגדיר את ההרשאות של כל האנשים.
          רק לך יש את כל ההרשאות, כולל מינוי והסרה של מנהלים.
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

        <Text style={styles.sectionTitle}>מנהלים והרשאותיהם ({usernames.length})</Text>
        {usernames.length === 0 ? (
          <Text style={styles.empty}>עדיין אין מנהלים נוספים. הוסף שם משתמש למטה.</Text>
        ) : (
          usernames.map((username) => (
            <View key={username} style={styles.card}>
              <View style={styles.row}>
                <MaterialCommunityIcons name="shield-account" size={28} color="#1A1A1A" />
                <View style={styles.info}>
                  <Text style={styles.name}>{username}</Text>
                  <Text style={styles.role}>{ROLE_LABELS.manager}</Text>
                </View>
                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() => remove(username)}
                  accessibilityRole="button"
                  accessibilityLabel={`הסרת המנהל ${username}`}
                >
                  <Text style={styles.removeText}>הסרה</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.permsBox}>
                {EDITABLE_PERMISSIONS.map(({ key, label }) => (
                  <View key={key} style={styles.permRow}>
                    <Switch
                      value={people[username][key] === true}
                      onValueChange={(value) => toggle(username, key, value)}
                      trackColor={{ false: '#CCC', true: '#D32F2F' }}
                      accessibilityLabel={`${label} עבור ${username}`}
                    />
                    <Text style={styles.permLabel}>{label}</Text>
                  </View>
                ))}
                <Text style={styles.permNote}>
                  מנהל עם ״עריכת מופע״ רואה את עיפרון עריכת המיקום והזמן במסך הבית.
                  משתמשים רגילים ואורחים לא רואים אותו.
                </Text>
              </View>
            </View>
          ))
        )}

        <Text style={styles.sectionTitle}>הוספת מנהל</Text>
        <Text style={styles.note}>
          הזן את שם המשתמש המדויק שהמנהל יירשם איתו באפליקציה,
          ואז קבע לו הרשאות במתגים למעלה. מנהל לא מקבל את הרשאות־העל שלך.
        </Text>
        <TextInput
          style={styles.input}
          value={newManager}
          onChangeText={setNewManager}
          placeholder="שם משתמש של המנהל"
          placeholderTextColor="#999"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="שם משתמש של מנהל חדש"
        />
        {!!error && <Text style={styles.error}>{error}</Text>}
        <TouchableOpacity style={styles.addButton} onPress={add} accessibilityRole="button">
          <Text style={styles.addText}>מינוי כמנהל</Text>
        </TouchableOpacity>

        <Text style={styles.limitNote}>
          שים לב: כרגע החשבונות וההרשאות נשמרים במכשיר הזה בלבד.
          כדי שהמנהלים יעבדו מכל מכשיר וההרשאות יהיו מאובטחות באמת,
          צריך backend עם חשבונות בצד שרת.
        </Text>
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
  inner: { padding: 20, paddingBottom: 50, maxWidth: 640, width: '100%', alignSelf: 'center' },
  screenTitle: { fontSize: 26, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', marginBottom: 10 },
  note: { fontSize: 15, color: '#555', textAlign: 'right', lineHeight: 22, marginBottom: 16 },
  sectionTitle: { fontSize: 20, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', marginTop: 18, marginBottom: 12 },
  card: {
    backgroundColor: '#FFF', borderRadius: 15, padding: 15, marginBottom: 12,
    elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4,
  },
  row: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  info: { flex: 1, alignItems: 'flex-end' },
  name: { fontSize: 18, fontWeight: 'bold', color: '#1A1A1A', textAlign: 'right' },
  role: { fontSize: 13, color: '#D32F2F', fontWeight: '700', textAlign: 'right', marginTop: 3 },
  empty: { fontSize: 15, color: '#777', textAlign: 'right' },
  permsBox: { marginTop: 12, borderTopWidth: 1, borderTopColor: '#EEE', paddingTop: 10 },
  permRow: {
    flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 6,
  },
  permLabel: { fontSize: 15, color: '#1A1A1A', fontWeight: '600', textAlign: 'right', flex: 1 },
  permNote: { fontSize: 12.5, color: '#888', textAlign: 'right', lineHeight: 18, marginTop: 8 },
  input: {
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#CCC', borderRadius: 12,
    padding: 14, fontSize: 16, marginBottom: 12, textAlign: 'right',
  },
  error: { color: '#D32F2F', fontWeight: 'bold', textAlign: 'right', marginBottom: 12 },
  addButton: { backgroundColor: '#D32F2F', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  addText: { color: '#FFF', fontSize: 17, fontWeight: 'bold' },
  removeButton: { borderWidth: 1.5, borderColor: '#D32F2F', borderRadius: 10, paddingVertical: 7, paddingHorizontal: 14 },
  removeText: { color: '#D32F2F', fontWeight: '800' },
  limitNote: { fontSize: 13, color: '#888', textAlign: 'right', lineHeight: 19, marginTop: 22 },
});
