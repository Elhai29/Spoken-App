import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { RSVP_CHOICES } from '../lib/notifications';
import { formatShowDate } from '../lib/show';

// מענה להודעת הפוש על מועד חדש. נפתח רק מלחיצה על ההתראה
// בטלפון (או מכפתור בחשבון), לא ככרטיס במסך הבית.
export default function RsvpModal({
  visible, notification, myChoice, summary, canSeeSummary, onAnswer, onClose,
}) {
  if (!notification) return null;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.veil}>
        <View style={styles.card}>
          <Text style={styles.title}>🔔 {notification.title}</Text>
          <Text style={styles.text}>
            {formatShowDate(notification.dateISO)}
            {notification.location ? ` · ${notification.location}` : ''}
          </Text>
          <Text style={styles.question}>{notification.question}</Text>
          <Text style={styles.text}>סמן לאיזו מטרה אתה מגיע:</Text>
          {RSVP_CHOICES.map((choice) => {
            const selected = myChoice === choice.key;
            return (
              <TouchableOpacity
                key={choice.key}
                style={[styles.button, selected && styles.buttonSelected]}
                onPress={() => onAnswer && onAnswer(choice.key)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={choice.label}
              >
                <MaterialCommunityIcons
                  name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                  size={24}
                  color={selected ? '#FFF' : '#D32F2F'}
                />
                <Text style={[styles.buttonText, selected && styles.buttonTextSelected]}>
                  {choice.label}
                </Text>
              </TouchableOpacity>
            );
          })}
          {!!myChoice && (
            <Text style={styles.saved}>התשובה נשמרה ✓ אפשר לשנות בכל רגע.</Text>
          )}
          {canSeeSummary && summary && (
            <View style={styles.summaryBox}>
              <Text style={styles.summaryTitle}>אישורי הגעה עד כה</Text>
              <Text style={styles.text}>
                🎤 מקריאי שירה ({summary.reader.length}):
                {summary.reader.length ? ` ${summary.reader.join(', ')}` : ' עדיין אין'}
              </Text>
              <Text style={styles.text}>
                🎧 קהל ({summary.audience.length}):
                {summary.audience.length ? ` ${summary.audience.join(', ')}` : ' עדיין אין'}
              </Text>
              <Text style={styles.text}>
                לא מגיעים ({summary['not-coming'].length}):
                {summary['not-coming'].length ? ` ${summary['not-coming'].join(', ')}` : ' עדיין אין'}
              </Text>
            </View>
          )}
          <TouchableOpacity style={styles.closeButton} onPress={onClose} accessibilityRole="button">
            <Text style={styles.closeText}>סגירה</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  veil: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center', alignItems: 'center', padding: 20,
  },
  card: {
    width: '100%', maxWidth: 460, backgroundColor: '#FFF',
    borderRadius: 20, padding: 22,
  },
  title: { fontSize: 21, fontWeight: '900', color: '#1A1A1A', textAlign: 'right' },
  text: { fontSize: 15.5, color: '#444', textAlign: 'right', lineHeight: 22, marginTop: 6 },
  question: { fontSize: 18, fontWeight: '900', color: '#D32F2F', textAlign: 'right', marginTop: 12 },
  button: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 10,
    borderWidth: 1.5, borderColor: '#D32F2F', borderRadius: 14,
    paddingVertical: 13, paddingHorizontal: 16, marginTop: 10,
  },
  buttonSelected: { backgroundColor: '#D32F2F' },
  buttonText: { fontSize: 16.5, fontWeight: '800', color: '#1A1A1A', textAlign: 'right', flex: 1 },
  buttonTextSelected: { color: '#FFF' },
  saved: { color: '#2E7D32', fontWeight: '800', textAlign: 'right', marginTop: 12 },
  summaryBox: { borderTopWidth: 1, borderTopColor: '#EEE', marginTop: 14, paddingTop: 10 },
  summaryTitle: { fontSize: 16, fontWeight: '900', color: '#1A1A1A', textAlign: 'right' },
  closeButton: { alignItems: 'center', paddingVertical: 12, marginTop: 8 },
  closeText: { color: '#666', fontSize: 15.5, fontWeight: '700' },
});
