import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ROLE_LABELS, permissionSummary } from '../lib/permissions';

// ההרשאות של האדם המחובר, מתחת לשם שלו בכניסה לאתר.
// כל אחד רואה רק את ההרשאות שלו; לשונית ניהול ההרשאות
// עצמה פתוחה למחבר האפליקציה בלבד.
export default function MyPermissions({ role, permissions, isParticipant }) {
  if (!role || role === 'guest') return null;
  const labels = permissionSummary(role, permissions, isParticipant);
  const roleText = isParticipant && role !== 'owner'
    ? `${ROLE_LABELS[role] || role} · משתתף`
    : (ROLE_LABELS[role] || role);
  return (
    <View style={styles.box} accessibilityLabel={`ההרשאות שלך: ${roleText}. ${labels.join(', ')}`}>
      <Text style={styles.role}>{roleText}</Text>
      <Text style={styles.title}>ההרשאות שלך:</Text>
      {labels.length === 0 ? (
        <Text style={styles.item}>צפייה במופעים ובמשתתפים, וסימון הגעה למופע חדש</Text>
      ) : (
        labels.map((label) => (
          <Text key={label} style={styles.item}>✓ {label}</Text>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignSelf: 'stretch', backgroundColor: '#FFF', borderRadius: 14,
    borderWidth: 1, borderColor: '#F0D9D9', padding: 13, marginBottom: 14,
  },
  role: { color: '#D32F2F', fontWeight: '900', fontSize: 15, textAlign: 'right' },
  title: { color: '#1A1A1A', fontWeight: '800', fontSize: 14.5, textAlign: 'right', marginTop: 6, marginBottom: 4 },
  item: { color: '#444', fontSize: 14.5, textAlign: 'right', lineHeight: 21 },
});
