import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Image,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MessageModal from './components/MessageModal';
import { ROLE_LABELS, OWNER_USERNAME } from './lib/permissions';
import MyPermissions from './components/MyPermissions';
import { notificationsSupported, notificationPermission, requestNotificationPermission, subscribeToPush } from './lib/push';
import { apiEnabled, apiRegister, apiLogin, setToken } from './lib/api';

// התחברות מקומית במכשיר בלבד (שלב ביניים עד שיוקם שרת).
// הסיסמה לא נשמרת כטקסט גלוי אלא כ-hash פשוט, אבל זו לא אבטחה
// אמיתית — לפני פרסום לקהל רחב חובה התחברות מול שרת (PUBLISHING.md).
const USERS_KEY = 'spoken-local-users';
const SESSION_KEY = 'spoken-session-user';

function hashPassword(username, password) {
  let h = 2166136261;
  const str = `${String(username).toLowerCase()}:${password}`;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `local$${(h >>> 0).toString(16)}`;
}

async function loadUsers() {
  try {
    const raw = await AsyncStorage.getItem(USERS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

export default function AuthScreen({ userName, role, permissions, isParticipant, hasShowNotification, onOpenRsvp, onLogin, onLogout }) {
  const [isRegistering, setIsRegistering] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [pushPermission, setPushPermission] = useState(() => notificationPermission());

  const handleAuth = async () => {
    const name = username.trim();
    if (name.length < 2) {
      setError('שם המשתמש חייב להיות באורך 2 תווים לפחות');
      return;
    }
    if (password.length < 8) {
      setError('הסיסמה חייבת להיות באורך 8 תווים לפחות');
      return;
    }
    setError('');
    setBusy(true);
    try {
      if (apiEnabled()) {
        // חשבון אמיתי בשרת Cloudflare, מסונכרן בין מכשירים.
        if (isRegistering && password !== confirmPassword) {
          setError('הסיסמאות אינן תואמות');
          return;
        }
        if (isRegistering) await apiRegister(name, password);
        else await apiLogin(name, password);
        await AsyncStorage.setItem(SESSION_KEY, name);
        onLogin(name);
        subscribeToPush().catch(() => {});
        if (isRegistering) {
          setMessage({ title: 'ברוכים הבאים ל-SPOKEN 🎤', body: `נרשמת בהצלחה כ${name}. מעכשיו תקבל הודעה כשנקבע מועד מופע חדש.` });
        }
        return;
      }
      const users = await loadUsers();
      if (isRegistering) {
        if (password !== confirmPassword) {
          setError('הסיסמאות אינן תואמות');
          return;
        }
        if (users[name]) {
          setError('שם המשתמש כבר תפוס במכשיר הזה. נסו להתחבר או בחרו שם אחר');
          return;
        }
        users[name] = { passwordHash: hashPassword(name, password), createdAt: new Date().toISOString() };
        await AsyncStorage.setItem(USERS_KEY, JSON.stringify(users));
        await AsyncStorage.setItem(SESSION_KEY, name);
        onLogin(name);
        setMessage({ title: 'ברוכים הבאים ל-SPOKEN 🎤', body: `נרשמת בהצלחה כ${name}.` });
      } else {
        const user = users[name];
        if (!user || user.passwordHash !== hashPassword(name, password)) {
          setError('שם משתמש או סיסמה אינם נכונים');
          return;
        }
        await AsyncStorage.setItem(SESSION_KEY, name);
        onLogin(name);
      }
    } catch (e) {
      setError(e && e.message ? e.message : 'משהו השתבש. נסו שוב.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem(SESSION_KEY);
      await setToken(null);
    } catch (e) {}
    onLogout();
  };

  if (userName) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.inner}>
          <Text style={styles.title}>החשבון שלי</Text>
          <Text style={styles.loggedText}>מחובר כ{userName} 👋</Text>
          <MyPermissions role={role} permissions={permissions} isParticipant={isParticipant} />
          {hasShowNotification && (
            <TouchableOpacity
              style={[styles.button, styles.pushButton]}
              onPress={onOpenRsvp}
              accessibilityRole="button"
              accessibilityLabel="מענה להודעת המופע החדש"
            >
              <Text style={styles.buttonText}>מענה להודעת המופע החדש 🔔</Text>
            </TouchableOpacity>
          )}
          {role === 'owner' && (
            <Text style={styles.noteText}>
              אתה מחבר האפליקציה ומנהל־העל: כל ההרשאות שלך, כולל עדכון המופע,
              עריכת תוכן וסרטונים, ומינוי מנהלים ממסך ״ניהול הרשאות״ בתפריט.
            </Text>
          )}
          {role === 'manager' && (
            <Text style={styles.noteText}>
              כמנהל אתה יכול לעדכן את המופע ולערוך תוכן וסרטונים.
              מינוי מנהלים והרשאות־על נשארים אצל {OWNER_USERNAME}, מחבר האפליקציה.
            </Text>
          )}
          <Text style={styles.noteText}>
            {apiEnabled() ? 'החשבון מסונכרן בשרת Cloudflare בין כל המכשירים.' : 'החשבון שמור במכשיר הזה בלבד בשלב זה. בהמשך תהיה התחברות מסונכרנת בין מכשירים.'}
          </Text>
          {notificationsSupported() && (
            <>
              <Text style={styles.noteText}>
                התראות מועד חדש: כשנקבע מופע חדש תקבל הודעה עם השאלה
                ״האם אתה בעניין להגיע?״ ותסמן קהל או מקריא שירה.
              </Text>
              <TouchableOpacity
                style={[styles.button, styles.pushButton]}
                disabled={pushPermission === 'granted'}
                onPress={async () => {
                  const result = await requestNotificationPermission();
                  setPushPermission(result);
                  setMessage(result === 'granted'
                    ? { title: 'ההתראות הופעלו 🔔', body: 'מעכשיו תקבל הודעה במכשיר הזה כשנקבע מועד מופע חדש.' }
                    : { title: 'ההתראות לא הופעלו', body: 'אפשר לאשר התראות בהגדרות הדפדפן. בכל מקרה, ההודעה תחכה לך במסך הבית כשתתחבר.' });
                }}
                accessibilityRole="button"
                accessibilityLabel="הפעלת התראות מועד חדש"
              >
                <Text style={styles.buttonText}>
                  {pushPermission === 'granted' ? 'התראות מופעלות 🔔' : 'הפעל התראות מועד חדש 🔔'}
                </Text>
              </TouchableOpacity>
            </>
          )}
          <TouchableOpacity
            style={styles.button}
            onPress={handleLogout}
            accessibilityRole="button"
            accessibilityLabel="התנתקות"
          >
            <Text style={styles.buttonText}>התנתקות</Text>
          </TouchableOpacity>
        </View>
        <MessageModal
          visible={message !== null}
          title={message ? message.title : ''}
          body={message ? message.body : ''}
          onClose={() => setMessage(null)}
        />
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <Image
            source={require('./assets/logo.png')}
            style={styles.logoImage}
            resizeMode="contain"
            accessibilityLabel="הלוגו של SPOKEN IL"
          />
          <Text style={styles.title}>{isRegistering ? 'הרשמה' : 'התחברות'}</Text>
          <Text style={styles.noteText}>
            אפשר לצפות במופעים ובמשתתפים גם בלי חשבון. התחברות נדרשת רק לעריכה ולניהול.
          </Text>

          <TextInput
            style={styles.input}
            placeholder="שם משתמש"
            placeholderTextColor="#999"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="שם משתמש"
          />
          <TextInput
            style={styles.input}
            placeholder="סיסמה (8 תווים לפחות)"
            placeholderTextColor="#999"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            accessibilityLabel="סיסמה"
          />
          {isRegistering && (
            <TextInput
              style={styles.input}
              placeholder="אימות סיסמה"
              placeholderTextColor="#999"
              secureTextEntry
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              accessibilityLabel="אימות סיסמה"
            />
          )}

          {!!error && <Text style={styles.errorText}>{error}</Text>}

          <TouchableOpacity
            style={[styles.button, busy && styles.buttonDisabled]}
            onPress={handleAuth}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={isRegistering ? 'הרשמה' : 'התחברות'}
          >
            <Text style={styles.buttonText}>{busy ? 'רגע…' : isRegistering ? 'הירשם' : 'התחבר'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setIsRegistering(!isRegistering);
              setError('');
            }}
            accessibilityRole="button"
          >
            <Text style={styles.toggleText}>
              {isRegistering ? 'כבר יש חשבון? התחבר' : 'אין חשבון? הירשם'}
            </Text>
          </TouchableOpacity>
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
  container: { flexGrow: 1, backgroundColor: '#F4F4F4', justifyContent: 'center' },
  inner: { padding: 25, maxWidth: 480, width: '100%', alignSelf: 'center', alignItems: 'stretch' },
  logoImage: { width: 180, height: 183, alignSelf: 'center', marginBottom: 8 },
  title: { fontSize: 32, fontWeight: '900', marginBottom: 14, color: '#1A1A1A', textAlign: 'center' },
  loggedText: { fontSize: 20, fontWeight: '800', color: '#1A1A1A', textAlign: 'center', marginBottom: 6 },
  roleText: { fontSize: 16, fontWeight: '900', color: '#D32F2F', textAlign: 'center', marginBottom: 12 },
  noteText: { fontSize: 15, color: '#666', textAlign: 'center', lineHeight: 22, marginBottom: 24 },
  input: {
    backgroundColor: '#FFF', padding: 16, borderRadius: 12, marginBottom: 14,
    borderWidth: 1, borderColor: '#CCC', fontSize: 16, textAlign: 'right',
  },
  errorText: { color: '#D32F2F', marginBottom: 14, fontWeight: 'bold', textAlign: 'right' },
  button: { backgroundColor: '#D32F2F', padding: 17, borderRadius: 12, alignItems: 'center' },
  buttonDisabled: { opacity: 0.55 },
  pushButton: { backgroundColor: '#1A1A1A', marginBottom: 12 },
  buttonText: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },
  toggleText: { marginTop: 20, color: '#555', fontWeight: '600', textAlign: 'center', fontSize: 16 },
});
