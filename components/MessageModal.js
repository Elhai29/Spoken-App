import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';

// חלון הודעה אחיד שעובד גם בווב וגם במובייל.
// (Alert.alert של React Native לא עובד בווב ויכול להשאיר מסך ריק.)
export default function MessageModal({ visible, title, body, onClose }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.veil}>
        <View style={styles.card} accessibilityRole="alert">
          {!!title && <Text style={styles.title}>{title}</Text>}
          {!!body && <Text style={styles.body}>{body}</Text>}
          <TouchableOpacity
            style={styles.button}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="סגירת ההודעה"
          >
            <Text style={styles.buttonText}>הבנתי</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  veil: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFF',
    borderRadius: 18,
    padding: 22,
    alignItems: 'stretch',
  },
  title: { fontSize: 20, fontWeight: '900', color: '#1A1A1A', textAlign: 'right', marginBottom: 8 },
  body: { fontSize: 16, color: '#444', textAlign: 'right', lineHeight: 23, marginBottom: 18 },
  button: { backgroundColor: '#D32F2F', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
});
