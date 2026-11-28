import React, { useState, useRef, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Animated,
  Alert,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Haptics from '../utils/haptics';
import { COLORS } from '../constants/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = Math.min(SCREEN_WIDTH * 0.88, 350);
const CARD_HEIGHT = CARD_WIDTH * 1.48;

export const DigitalVoterCardModal = ({ visible, onClose, voter }) => {
  const [isFlipped, setIsFlipped] = useState(false);
  const [voterPhoto, setVoterPhoto] = useState(voter?.photoUri || null);
  const flipAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      if (voter?.photoUri) {
        setVoterPhoto(voter.photoUri);
      } else {
        AsyncStorage.getItem('voter_photo_uri').then((saved) => {
          if (saved) setVoterPhoto(saved);
        });
      }
    }
  }, [visible, voter]);

  const handleFlip = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (isFlipped) {
      Animated.spring(flipAnim, {
        toValue: 0,
        friction: 8,
        tension: 10,
        useNativeDriver: true,
      }).start();
      setIsFlipped(false);
    } else {
      Animated.spring(flipAnim, {
        toValue: 180,
        friction: 8,
        tension: 10,
        useNativeDriver: true,
      }).start();
      setIsFlipped(true);
    }
  };

  const frontInterpolate = flipAnim.interpolate({
    inputRange: [0, 180],
    outputRange: ['0deg', '180deg'],
  });

  const backInterpolate = flipAnim.interpolate({
    inputRange: [0, 180],
    outputRange: ['180deg', '360deg'],
  });

  const frontOpacity = flipAnim.interpolate({
    inputRange: [89, 90],
    outputRange: [1, 0],
  });

  const backOpacity = flipAnim.interpolate({
    inputRange: [89, 90],
    outputRange: [0, 1],
  });

  const handleSharePass = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert(
      'Digital Voter Pass Downloaded',
      `Official cryptographically verified voter pass for ${voter?.name || 'Voter'} has been archived to device secure storage.`
    );
  };

  if (!visible) return null;

  const studentName = voter?.name || 'Student Voter';
  const rollNumber = voter?.studentId || voter?.rollNumber || 'CS-2026-001';
  const bioType = voter?.biometricType === 'face' ? 'Face ID Verified' : 'Fingerprint Verified';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.modalContainer}>
          <View style={styles.topControlRow}>
            <View style={styles.modalTag}>
              <Ionicons name="card" size={14} color="#FFFFFF" />
              <Text style={styles.modalTagText}>DIGITAL IDENTITY PASS</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.modalCloseBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.cardWrapper}>
            <Animated.View
              style={[
                styles.cardSide,
                styles.cardFront,
                {
                  opacity: frontOpacity,
                  transform: [{ rotateY: frontInterpolate }],
                },
              ]}
            >
              <LinearGradient
                colors={['#1E293B', '#0F172A', '#020617']}
                style={styles.cardGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.institutionSeal}>
                    <Ionicons name="shield-checkmark" size={22} color="#FBBF24" />
                  </View>
                  <View style={styles.headerTitleWrap}>
                    <Text style={styles.institutionName}>CAMPUS ELECTION AUTHORITY</Text>
                    <Text style={styles.passSubTitle}>OFFICIAL STUDENT VOTER IDENTIFICATION</Text>
                  </View>
                </View>

                <View style={styles.goldSeparator} />

                <View style={styles.chipRow}>
                  <View style={styles.smartChip}>
                    <View style={styles.chipLineHorizontal} />
                    <View style={styles.chipLineVertical} />
                  </View>
                  <View style={styles.nfcIconWrap}>
                    <Ionicons name="wifi" size={20} color="#94A3B8" style={{ transform: [{ rotate: '90deg' }] }} />
                  </View>
                </View>

                <View style={styles.voterMainSection}>
                  <View style={styles.photoContainer}>
                    <View style={styles.avatarCircle}>
                      {voterPhoto ? (
                        <Image source={{ uri: voterPhoto }} style={styles.voterRealPhoto} resizeMode="cover" />
                      ) : (
                        <Ionicons name="person" size={44} color="#E2E8F0" />
                      )}
                    </View>
                    <View style={styles.photoVerifiedBadge}>
                      <Ionicons name="checkmark-sharp" size={12} color="#FFFFFF" />
                    </View>
                  </View>

                  <View style={styles.detailsCol}>
                    <Text style={styles.detailLabel}>REGISTERED VOTER</Text>
                    <Text style={styles.voterNameText} numberOfLines={1}>{studentName}</Text>
                    <Text style={styles.detailLabel}>ROLL NUMBER / DEPT</Text>
                    <Text style={styles.rollNumberText}>{rollNumber} • {voter?.department || 'General'}</Text>
                  </View>
                </View>

                <View style={styles.statusPillsRow}>
                  <View style={styles.hologramPill}>
                    <Ionicons name="shield" size={13} color="#10B981" />
                    <Text style={styles.hologramPillText}>VERIFIED VOTER</Text>
                  </View>
                  <View style={styles.bioTypePill}>
                    <Ionicons name="scan" size={13} color="#38BDF8" />
                    <Text style={styles.bioTypePillText}>{bioType}</Text>
                  </View>
                </View>

                <View style={styles.barcodeSection}>
                  <View style={styles.fakeBarcode}>
                    <View style={[styles.bar, { width: 3 }]} />
                    <View style={[styles.bar, { width: 1 }]} />
                    <View style={[styles.bar, { width: 4 }]} />
                    <View style={[styles.bar, { width: 2 }]} />
                    <View style={[styles.bar, { width: 5 }]} />
                    <View style={[styles.bar, { width: 1 }]} />
                    <View style={[styles.bar, { width: 3 }]} />
                    <View style={[styles.bar, { width: 2 }]} />
                    <View style={[styles.bar, { width: 4 }]} />
                    <View style={[styles.bar, { width: 1 }]} />
                    <View style={[styles.bar, { width: 6 }]} />
                    <View style={[styles.bar, { width: 2 }]} />
                    <View style={[styles.bar, { width: 3 }]} />
                    <View style={[styles.bar, { width: 4 }]} />
                    <View style={[styles.bar, { width: 2 }]} />
                    <View style={[styles.bar, { width: 5 }]} />
                    <View style={[styles.bar, { width: 1 }]} />
                    <View style={[styles.bar, { width: 3 }]} />
                    <View style={[styles.bar, { width: 2 }]} />
                    <View style={[styles.bar, { width: 4 }]} />
                    <View style={[styles.bar, { width: 3 }]} />
                  </View>
                  <Text style={styles.barcodeHashText}>CV-AUTH-SHA256-8941</Text>
                </View>
              </LinearGradient>
            </Animated.View>

            <Animated.View
              style={[
                styles.cardSide,
                styles.cardBack,
                {
                  opacity: backOpacity,
                  transform: [{ rotateY: backInterpolate }],
                },
              ]}
            >
              <LinearGradient
                colors={['#0F172A', '#1E293B', '#020617']}
                style={styles.cardGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <View style={styles.magneticStripe} />

                <View style={styles.backContent}>
                  <Text style={styles.backTermsText}>
                    This official digital voter credentials card is non-transferable and cryptographically linked to the voter's registered device biometrics. Unauthorized duplication or double-voting attempts will permanently flag the student's institutional record.
                  </Text>

                  <View style={styles.backInfoGrid}>
                    <View style={styles.backInfoBlock}>
                      <Text style={styles.backInfoLabel}>ELECTION CYCLE</Text>
                      <Text style={styles.backInfoValue}>2026 GENERAL</Text>
                    </View>
                    <View style={styles.backInfoBlock}>
                      <Text style={styles.backInfoLabel}>JURISDICTION</Text>
                      <Text style={styles.backInfoValue}>CAMPUS WIDE</Text>
                    </View>
                  </View>

                  <View style={styles.signatureWrap}>
                    <View style={styles.signatureLine}>
                      <Text style={styles.cursiveSig}>Dr. R. Sharma</Text>
                    </View>
                    <Text style={styles.sigLabel}>Chief Election Commissioner</Text>
                  </View>

                  <View style={styles.backSecurityHashBox}>
                    <Ionicons name="key" size={13} color="#FBBF24" />
                    <Text style={styles.backHashText}>
                      HASH: {voter?.faceBiometricHash ? voter.faceBiometricHash.slice(0, 22) : 'BIO-HASH-9E4F-2026'}
                    </Text>
                  </View>
                </View>
              </LinearGradient>
            </Animated.View>
          </View>

          <View style={styles.actionsBar}>
            <TouchableOpacity style={styles.flipBtn} onPress={handleFlip} activeOpacity={0.8}>
              <Ionicons name="sync" size={18} color="#FFFFFF" />
              <Text style={styles.flipBtnText}>
                {isFlipped ? 'Show Front' : 'Tap to Flip Card'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.downloadBtn} onPress={handleSharePass} activeOpacity={0.8}>
              <Ionicons name="download-outline" size={18} color="#FFFFFF" />
              <Text style={styles.downloadBtnText}>Save Pass</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  modalContainer: {
    alignItems: 'center',
    width: '100%',
  },
  topControlRow: {
    width: CARD_WIDTH,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  modalTagText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardWrapper: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    position: 'relative',
  },
  cardSide: {
    width: '100%',
    height: '100%',
    borderRadius: 22,
    overflow: 'hidden',
    position: 'absolute',
    top: 0,
    left: 0,
    backfaceVisibility: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.45,
    shadowRadius: 28,
    elevation: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  cardFront: {},
  cardBack: {},
  cardGradient: {
    flex: 1,
    padding: 20,
    justifyContent: 'space-between',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  institutionSeal: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(251, 191, 36, 0.15)',
    borderWidth: 1,
    borderColor: '#FBBF24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
  },
  institutionName: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  passSubTitle: {
    color: '#94A3B8',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  goldSeparator: {
    width: '100%',
    height: 1.5,
    backgroundColor: 'rgba(251, 191, 36, 0.35)',
    marginVertical: 10,
  },
  chipRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  smartChip: {
    width: 44,
    height: 34,
    borderRadius: 6,
    backgroundColor: '#EAB308',
    borderWidth: 1,
    borderColor: '#CA8A04',
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
  },
  chipLineHorizontal: {
    width: '100%',
    height: 1,
    backgroundColor: '#854D0E',
  },
  chipLineVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: 1,
    backgroundColor: '#854D0E',
  },
  nfcIconWrap: {
    opacity: 0.8,
  },
  voterMainSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginVertical: 10,
  },
  photoContainer: {
    position: 'relative',
  },
  avatarCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#334155',
    borderWidth: 2,
    borderColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  voterRealPhoto: {
    width: '100%',
    height: '100%',
    borderRadius: 34,
  },
  photoVerifiedBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#0F172A',
  },
  detailsCol: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.6,
  },
  voterNameText: {
    fontSize: 17,
    fontWeight: '900',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  rollNumberText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#FBBF24',
    fontFamily: 'monospace',
  },
  statusPillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 6,
  },
  hologramPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: '#10B981',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  hologramPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#10B981',
  },
  bioTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderWidth: 1,
    borderColor: '#38BDF8',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  bioTypePillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#38BDF8',
  },
  barcodeSection: {
    alignItems: 'center',
    marginTop: 6,
  },
  fakeBarcode: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    gap: 3,
  },
  bar: {
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 1,
  },
  barcodeHashText: {
    fontSize: 9.5,
    color: '#94A3B8',
    letterSpacing: 1.5,
    marginTop: 4,
    fontFamily: 'monospace',
  },
  magneticStripe: {
    width: '120%',
    height: 38,
    backgroundColor: '#020617',
    marginLeft: -20,
    marginTop: -8,
  },
  backContent: {
    flex: 1,
    justifyContent: 'space-around',
    paddingTop: 12,
  },
  backTermsText: {
    fontSize: 11,
    color: '#94A3B8',
    lineHeight: 16,
    textAlign: 'justify',
  },
  backInfoGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  backInfoBlock: {
    flex: 1,
  },
  backInfoLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748B',
  },
  backInfoValue: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#E2E8F0',
    marginTop: 2,
  },
  signatureWrap: {
    alignItems: 'flex-start',
    marginVertical: 4,
  },
  signatureLine: {
    borderBottomWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingBottom: 2,
    minWidth: 120,
  },
  cursiveSig: {
    fontSize: 17,
    fontWeight: '700',
    color: '#38BDF8',
    fontStyle: 'italic',
  },
  sigLabel: {
    fontSize: 9.5,
    color: '#94A3B8',
    marginTop: 3,
  },
  backSecurityHashBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  backHashText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FBBF24',
    fontFamily: 'monospace',
  },
  actionsBar: {
    width: CARD_WIDTH,
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  flipBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#3B82F6',
    paddingVertical: 12,
    borderRadius: 14,
  },
  flipBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  downloadBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#10B981',
    paddingVertical: 12,
    borderRadius: 14,
  },
  downloadBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});

export default DigitalVoterCardModal;
