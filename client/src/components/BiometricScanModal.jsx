import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import Haptics from '../utils/haptics';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { FaceCameraModal } from './FaceCameraModal';

export const BiometricScanModal = ({ visible, onClose, onSuccess, voterName, expectedHash, studentSeed }) => {
  const [scanStatus, setScanStatus] = useState('scanning');
  const [bioType, setBioType] = useState('face');
  const [statusMessage, setStatusMessage] = useState('Initiating biometric scan...');

  useEffect(() => {
    if (visible) {
      setScanStatus('scanning');
      setBioType('face');
      setStatusMessage('Initiating biometric scan...');
    }
  }, [visible]);

  useEffect(() => {
    if (visible && bioType === 'fingerprint' && scanStatus === 'scanning') {
      runFingerprintVerify();
    }
  }, [visible, bioType]);

  const runFingerprintVerify = async () => {
    setStatusMessage('Waiting for OS biometric hardware verification...');
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !isEnrolled) {
        setScanStatus('scanning');
        setStatusMessage('No OS fingerprint hardware enrolled. Switch to Live Face Camera.');
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Authenticate Device Keystore for Ballot',
        fallbackLabel: 'Use Device Passcode',
      });
      if (result.success) {
        handleVerificationSuccess({ type: 'fingerprint', faceBiometricHash: expectedHash });
      } else {
        setStatusMessage('Hardware biometric verification was cancelled or failed.');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    } catch {
      setStatusMessage('Hardware biometric prompt failed. Use Live Face Camera.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleVerificationSuccess = (bioData = { type: 'face' }) => {
    setScanStatus('verified');
    const isFace = typeof bioData === 'object' ? bioData.type === 'face' : bioData === 'face';
    setStatusMessage(isFace ? 'Face Confirmed. Sealing Ballot...' : 'Fingerprint Confirmed. Sealing Ballot...');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => {
      onSuccess(bioData);
    }, 850);
  };

  if (!visible) return null;

  if (bioType === 'face') {
    return (
      <FaceCameraModal
        visible={visible}
        onClose={onClose}
        onSuccess={(bioData) => handleVerificationSuccess(bioData)}
        title="Biometric Ballot Authentication"
        subtitle={`Live facial scan for ${voterName || 'Student Voter'}`}
        mode="verify"
        expectedHash={expectedHash}
        studentSeed={studentSeed || voterName}
      />
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.statusPill}>
              <Ionicons name="shield-checkmark" size={14} color={COLORS.emerald} />
              <Text style={styles.statusPillText}>Fingerprint Verification</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={[styles.avatarBox, scanStatus === 'verified' && styles.avatarBoxSuccess]}>
            <Ionicons
              name={scanStatus === 'verified' ? 'checkmark-circle' : 'finger-print-outline'}
              size={54}
              color={scanStatus === 'verified' ? COLORS.emerald : COLORS.primary}
            />
          </View>

          <Text style={styles.title}>
            {scanStatus === 'verified' ? 'Fingerprint Confirmed' : 'Fingerprint Scan'}
          </Text>
          <Text style={styles.subtitle}>
            {scanStatus === 'verified'
              ? `Voter identity confirmed for ${voterName || 'Student Voter'}.`
              : `Place enrolled finger on sensor to authenticate ballot for ${voterName || 'Student Voter'}.`}
          </Text>

          <View style={[styles.statusBox, scanStatus === 'verified' && styles.statusBoxSuccess]}>
            {scanStatus === 'scanning' ? (
              <ActivityIndicator size="small" color={COLORS.primary} />
            ) : (
              <Ionicons name="checkmark-circle" size={17} color={COLORS.emerald} />
            )}
            <Text style={[styles.statusText, scanStatus === 'verified' && styles.statusTextSuccess]}>
              {statusMessage}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.switchBtn}
            onPress={() => runFingerprintVerify()}
            activeOpacity={0.7}
          >
            <Ionicons name="finger-print-outline" size={17} color={COLORS.primary} />
            <Text style={styles.switchBtnText}>Retry Fingerprint Sensor</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.switchBtn, { marginTop: 10, backgroundColor: '#F1F5F9' }]}
            onPress={() => setBioType('face')}
            activeOpacity={0.7}
          >
            <Ionicons name="scan-outline" size={17} color={COLORS.text} />
            <Text style={[styles.switchBtnText, { color: COLORS.text }]}>Switch to Live Face Camera Scanner</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
  },
  headerRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.tintEmerald,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusPillText: {
    color: COLORS.emerald,
    fontSize: 12.5,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 14,
    backgroundColor: COLORS.surfaceLight,
  },
  avatarBox: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: COLORS.surfaceLight,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  avatarBoxSuccess: {
    borderColor: COLORS.emerald,
    backgroundColor: COLORS.tintEmerald,
  },
  title: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 6,
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14.5,
    textAlign: 'center',
    marginBottom: 18,
    lineHeight: 20,
    paddingHorizontal: 10,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceLight,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  statusBoxSuccess: {
    backgroundColor: COLORS.tintEmerald,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  statusText: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  statusTextSuccess: {
    color: COLORS.emerald,
  },
  switchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#EEF2FF',
  },
  switchBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
});

export default BiometricScanModal;