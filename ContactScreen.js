import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, KeyboardAvoidingView, Platform, Linking,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CONTACT } from './data';
import MessageModal from './components/MessageModal';
import { apiEnabled, postAudition } from './lib/api';

const AUDITIONS_KEY = 'spoken-auditions';

export default function ContactScreen() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [style, setStyle] = useState('');
  const [about, setAbout] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState(null);

  const submit = async () => {
    if (name.trim().length < 2) {
      setError('יש להזין שם מלא');
      return;
    }
    if (!/^0\d{8,9}$/.test(phone.replace(/[-\s]/g, ''))) {
      setError('מספר הטלפון לא תקין. למשל: 0501234567');
      return;
    }
    if (!style.trim()) {
      setError('יש לספר מה הסגנון שלך (ספוקן וורד, ראפ, שירה…)');
      return;
    }
    setError('');

    const entry = {
      name: name.trim(),
      phone: phone.trim(),
      style: style.trim(),
      about: about.trim(),
      sentAt: new Date().toISOString(),
    };

    // שרת מחובר: האודישן נשלח ישירות לשרת Cloudflare.
    if (apiEnabled()) {
      try {
        await postAudition(entry);
        setMessage({
          title: 'האודישן נשלח 🎤',
          body: 'הפרטים הגיעו אלינו. נחזור אליך אם זה מתאים למופע הבא.',
        });
        setName(''); setPhone(''); setStyle(''); setAbout('');
        return;
      } catch (e) {
        setError(e && e.message ? e.message : 'שליחת האודישן נכשלה. נסו שוב.');
        return;
      }
    }

    // אם הוגדר מייל אמיתי ב-data.js — פותחים את אפליקציית המייל מוכנה לשליחה.
    if (CONTACT.email) {
      const subject = encodeURIComponent(`אודישן ל-SPOKEN — ${entry.name}`);
      const body = encodeURIComponent(
        `שם: ${entry.name}\nטלפון: ${entry.phone}\nסגנון: ${entry.style}\n\n${entry.about}`
      );
      try {
        await Linking.openURL(`mailto:${CONTACT.email}?subject=${subject}&body=${body}`);
        setMessage({
          title: 'כמעט שם 🎤',
          body: 'נפתחה אפליקציית המייל עם הפרטים שלך. נשאר רק ללחוץ "שלח".',
        });
        return;
      } catch (e) {
        // נופלים לשמירה מקומית למטה
      }
    }

    try {
      const raw = await AsyncStorage.getItem(AUDITIONS_KEY);
      const list = raw ? JSON.parse(raw) : [];
      list.push(entry);
      await AsyncStorage.setItem(AUDITIONS_KEY, JSON.stringify(list));
    } catch (e) {}

    setMessage({
      title: 'הפרטים נשמרו 🎤',
      body: 'תודה! הפרטים נשמרו במכשיר. שליחה ישירה למנהלי SPOKEN תופעל כשיוגדר מייל/שרת — בינתיים אפשר לפנות אלינו ישירות בפרטי הקשר שלמטה, אם מופיעים.',
    });
    setName('');
    setPhone('');
    setStyle('');
    setAbout('');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <View style={styles.hero}>
            <MaterialCommunityIcons name="microphone-variant" size={46} color="#D32F2F" />
            <Text style={styles.heroTitle}>רוצים להופיע במופע הבא?</Text>
            <Text style={styles.heroText}>מלאו את הפרטים ונחזור אליכם לגבי אודישנים 🎤</Text>
          </View>

          <Text style={styles.label}>שם מלא</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="השם שלך"
            placeholderTextColor="#999"
            accessibilityLabel="שם מלא"
          />

          <Text style={styles.label}>טלפון</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            placeholder="0501234567"
            placeholderTextColor="#999"
            keyboardType="phone-pad"
            accessibilityLabel="מספר טלפון"
          />

          <Text style={styles.label}>סגנון</Text>
          <TextInput
            style={styles.input}
            value={style}
            onChangeText={setStyle}
            placeholder="ספוקן וורד / ראפ / שירה…"
            placeholderTextColor="#999"
            accessibilityLabel="סגנון ההופעה"
          />

          <Text style={styles.label}>קצת עליך (לא חובה)</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={about}
            onChangeText={setAbout}
            placeholder="ניסיון במה, קישור לסרטון, מה שתרצו שנדע…"
            placeholderTextColor="#999"
            multiline
            accessibilityLabel="קצת עליך"
          />

          {!!error && <Text style={styles.errorText}>{error}</Text>}

          <TouchableOpacity
            style={styles.button}
            onPress={submit}
            accessibilityRole="button"
            accessibilityLabel="שליחת פרטי אודישן"
          >
            <Text style={styles.buttonText}>שליחה לאודישנים</Text>
          </TouchableOpacity>

          {(!!CONTACT.phone || !!CONTACT.email) && (
            <View style={styles.contactBox}>
              {!!CONTACT.phone && <Text style={styles.contactText}>📞 טלפון: {CONTACT.phone}</Text>}
              {!!CONTACT.email && <Text style={styles.contactText}>✉️ מייל: {CONTACT.email}</Text>}
            </View>
          )}
        </View>
      </ScrollView>

      <MessageModal
        visible={message !== null}
        title={message ? message.title : ''}
        body={message ? message.body : ''}
        onClose={() => setMessage(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: '#F4F4F4' },
  inner: { padding: 22, maxWidth: 560, width: '100%', alignSelf: 'center' },
  hero: { alignItems: 'center', marginBottom: 24, marginTop: 8 },
  heroTitle: { fontSize: 24, fontWeight: '900', color: '#1A1A1A', textAlign: 'center', marginTop: 10 },
  heroText: { fontSize: 16, color: '#555', textAlign: 'center', marginTop: 6 },
  label: { fontSize: 14, fontWeight: '700', color: '#444', textAlign: 'right', marginBottom: 6 },
  input: {
    backgroundColor: '#FFF', padding: 15, borderRadius: 12, marginBottom: 16,
    borderWidth: 1, borderColor: '#CCC', fontSize: 16, textAlign: 'right',
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  errorText: { color: '#D32F2F', fontWeight: 'bold', textAlign: 'right', marginBottom: 14 },
  button: { backgroundColor: '#D32F2F', padding: 17, borderRadius: 12, alignItems: 'center' },
  buttonText: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },
  contactBox: {
    backgroundColor: '#FFF', borderRadius: 14, padding: 16, marginTop: 22,
    alignItems: 'flex-end', gap: 6,
  },
  contactText: { fontSize: 16, color: '#333', fontWeight: '600' },
});
