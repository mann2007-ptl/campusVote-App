import React from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet, ScrollView, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';

export const ManifestoModal = ({ visible, candidate, onClose }) => {
  if (!candidate) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent={true}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.dragHandle} />

          <View style={styles.header}>
            <Image
              source={{
                uri: candidate.photoUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb',
              }}
              style={styles.avatar}
            />
            <View style={styles.headerInfo}>
              <Text style={styles.candidateName}>{candidate.name}</Text>
              <Text style={styles.subtitle}>
                {candidate.department || 'Campus Candidate'}{candidate.studentId ? ` • ${candidate.studentId}` : ''}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          {candidate.slogan ? (
            <View style={styles.sloganCard}>
              <Ionicons name="sparkles" size={14} color={COLORS.primary} />
              <Text style={styles.sloganCardText}>"{candidate.slogan}"</Text>
            </View>
          ) : null}

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            <Text style={styles.sectionTitle}>Campaign Agenda Items</Text>

            {candidate.manifesto && candidate.manifesto.length > 0 ? (
              candidate.manifesto.map((item, index) => (
                <View key={index} style={styles.pointRow}>
                  <View style={styles.pointNumber}>
                    <Text style={styles.pointNumberText}>{index + 1}</Text>
                  </View>
                  <Text style={styles.pointText}>{item}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.emptyText}>No manifesto promises registered for this candidate.</Text>
            )}
          </ScrollView>

          <TouchableOpacity style={styles.doneBtn} onPress={onClose} activeOpacity={0.85}>
            <Text style={styles.doneBtnText}>Close Manifesto</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 22,
    maxHeight: '75%',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderLight,
    alignSelf: 'center',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: COLORS.primary,
    marginRight: 12,
  },
  headerInfo: {
    flex: 1,
  },
  candidateName: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    marginTop: 2,
    fontWeight: '600',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceLight,
  },
  sloganCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 14,
  },
  sloganCardText: {
    fontSize: 12.5,
    fontStyle: 'italic',
    color: COLORS.primary,
    flex: 1,
    fontWeight: '600',
  },
  body: {
    marginBottom: 18,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.surfaceLight,
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pointNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.tintPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  pointNumberText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  pointText: {
    color: COLORS.text,
    fontSize: 14.5,
    lineHeight: 20,
    flex: 1,
    fontWeight: '500',
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13.5,
    textAlign: 'center',
    paddingVertical: 20,
  },
  doneBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  doneBtnText: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: '800',
  },
});
