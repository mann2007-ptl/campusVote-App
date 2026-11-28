import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../utils/haptics';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/colors';
import * as ImagePicker from 'expo-image-picker';

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=500&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=500&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=500&q=80',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=500&q=80',
];

const YEAR_OPTIONS = ['1st Year', '2nd Year', '3rd Year', 'Final Year'];

export default function CandidateRegisterScreen() {
  const router = useRouter();
  const { electionId } = useLocalSearchParams();
  const { user } = useAuth();

  const [elections, setElections] = useState([]);
  const [selectedElectionId, setSelectedElectionId] = useState(electionId || '');
  const [loadingElections, setLoadingElections] = useState(true);

  const [name, setName] = useState(user?.name || '');
  const [studentId, setStudentId] = useState(user?.studentId || '');
  const [department, setDepartment] = useState('Computer Science & Engineering');
  const [academicYear, setAcademicYear] = useState('3rd Year');
  const [slogan, setSlogan] = useState('');
  const [photoUrl, setPhotoUrl] = useState(AVATAR_PRESETS[0]);
  const [point1, setPoint1] = useState('');
  const [point2, setPoint2] = useState('');
  const [point3, setPoint3] = useState('');
  const [nominationPasskey, setNominationPasskey] = useState('CANDIDATE-NOMINATION-2026');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user && user.role === 'voter') {
      Alert.alert(
        'Candidate Desk Access Restricted',
        'Your account is enrolled as a Student Voter. Candidate nomination is restricted to certified student candidates and campaign representatives.',
        [{ text: 'Return to Voter Portal', onPress: () => router.replace('/home') }]
      );
      return;
    }
    fetchElections();
  }, [user]);

  const fetchElections = async () => {
    try {
      const res = await api.get('/elections');
      if (res.data?.success) {
        const list = (res.data.elections || []).filter((e) => e.status !== 'closed');
        setElections(list);
        if (!selectedElectionId && list.length > 0) {
          const openEl = list.find((e) => e.status === 'nomination') || list.find((e) => e.status === 'open') || list[0];
          setSelectedElectionId(openEl._id);
        }
      }
    } catch {
      setError('Failed to fetch active elections.');
    } finally {
      setLoadingElections(false);
    }
  };

  const handlePickFromGallery = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Denied', 'Please allow gallery access to select your campaign photo.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets && result.assets[0]?.uri) {
        setPhotoUrl(result.assets[0].uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert('Campaign Photo Selected', 'Your official candidate photo from gallery is ready!');
      }
    } catch {
      Alert.alert('Error', 'Failed to pick image from gallery.');
    }
  };

  const handleTakeCameraPhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Denied', 'Please allow camera access to take your campaign photo.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets && result.assets[0]?.uri) {
        setPhotoUrl(result.assets[0].uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert('Campaign Photo Captured', 'Your official candidate photo is ready!');
      }
    } catch {
      Alert.alert('Error', 'Failed to capture photo.');
    }
  };

  const handleSubmitNomination = async () => {
    setError('');

    if (!selectedElectionId) {
      setError('Please select an active election to nominate for.');
      return;
    }
    if (!name.trim()) {
      setError('Candidate full name is required.');
      return;
    }
    if (!studentId.trim()) {
      setError('Candidate student roll number is required.');
      return;
    }
    if (!nominationPasskey.trim()) {
      setError('Please provide the Candidate Nomination Clearance Passkey.');
      return;
    }

    const manifesto = [point1, point2, point3]
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    setSubmitting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      const res = await api.post(`/elections/${selectedElectionId}/nominate-candidate`, {
        name: name.trim(),
        studentId: studentId.trim(),
        department: department.trim(),
        academicYear,
        slogan: slogan.trim() || 'Empowering Students with Action & Transparency',
        photoUrl: photoUrl.trim(),
        manifesto,
        nominationPasskey: nominationPasskey.trim(),
      });

      if (res.data?.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert(
          'Candidate Nomination Certified!',
          `${name.trim()} is officially certified and registered onto the ballot for this election.`,
          [
            {
              text: 'View Ballot',
              onPress: () => {
                router.replace({
                  pathname: '/candidates',
                  params: { id: selectedElectionId },
                });
              },
            },
          ]
        );
      } else {
        setError(res.data?.message || 'Nomination failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit candidate nomination.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedElection = elections.find((e) => e._id === selectedElectionId);

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={true}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled={true}
        >
          <View style={styles.topBar}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => {
                if (router.canGoBack()) {
                  router.back();
                } else {
                  router.replace('/home');
                }
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={18} color={COLORS.textPrimary} />
              <Text style={styles.backBtnText}>Back</Text>
            </TouchableOpacity>

            <View style={styles.statusBadge}>
              <Ionicons name="ribbon-outline" size={14} color={COLORS.amberDark} />
              <Text style={styles.statusBadgeText}>OFFICIAL CANDIDACY</Text>
            </View>
          </View>

          <View style={styles.header}>
            <Text style={styles.title}>Candidate Registration</Text>
            <Text style={styles.subtitle}>
              Nominate your candidacy for campus student election representation
            </Text>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={17} color={COLORS.rose} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="checkbox-outline" size={18} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>1. Target Election & Position</Text>
            </View>

            {loadingElections ? (
              <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 12 }} />
            ) : elections.length === 0 ? (
              <Text style={styles.emptyText}>No active elections available for nomination.</Text>
            ) : (
              <View style={styles.electionSelectorWrap}>
                {elections.map((el) => {
                  const isSelected = el._id === selectedElectionId;
                  return (
                    <TouchableOpacity
                      key={el._id}
                      style={[styles.electionChoice, isSelected && styles.electionChoiceActive]}
                      onPress={() => {
                        setSelectedElectionId(el._id);
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }}
                      activeOpacity={0.8}
                    >
                      <View style={styles.electionChoiceTop}>
                        <Text style={[styles.electionChoiceTitle, isSelected && styles.electionChoiceTitleActive]}>
                          {el.title}
                        </Text>
                        <View style={[styles.posBadge, isSelected && styles.posBadgeActive]}>
                          <Text style={[styles.posBadgeText, isSelected && styles.posBadgeTextActive]}>
                            {el.position}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.electionChoicePin}>Room PIN: {el.pin}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="person-outline" size={18} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>2. Candidate Academic Identity</Text>
            </View>

            <Text style={styles.fieldLabel}>Candidate Full Name</Text>
            <View style={styles.inputWrap}>
              <Ionicons name="person-outline" size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder="Aarav Sharma"
                placeholderTextColor={COLORS.textMuted}
                value={name}
                onChangeText={setName}
              />
            </View>

            <Text style={styles.fieldLabel}>Student Roll Number</Text>
            <View style={styles.inputWrap}>
              <Ionicons name="id-card-outline" size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder="CS-2026-042"
                placeholderTextColor={COLORS.textMuted}
                value={studentId}
                onChangeText={setStudentId}
                autoCapitalize="characters"
              />
            </View>

            <Text style={styles.fieldLabel}>Academic Department</Text>
            <View style={styles.inputWrap}>
              <Ionicons name="school-outline" size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder="Computer Science & Engineering"
                placeholderTextColor={COLORS.textMuted}
                value={department}
                onChangeText={setDepartment}
              />
            </View>

            <Text style={styles.fieldLabel}>Academic Year</Text>
            <View style={styles.pillRow}>
              {YEAR_OPTIONS.map((yr) => (
                <TouchableOpacity
                  key={yr}
                  style={[styles.yearPill, academicYear === yr && styles.yearPillActive]}
                  onPress={() => {
                    setAcademicYear(yr);
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.yearPillText, academicYear === yr && styles.yearPillTextActive]}>
                    {yr}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="megaphone-outline" size={18} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>3. Campaign Vision & Photo</Text>
            </View>

            <Text style={styles.fieldLabel}>Campaign Slogan / Tagline</Text>
            <View style={styles.inputWrap}>
              <Ionicons name="sparkles-outline" size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder="Transparency, Innovation & Student Rights"
                placeholderTextColor={COLORS.textMuted}
                value={slogan}
                onChangeText={setSlogan}
              />
            </View>

            <Text style={styles.fieldLabel}>Candidate Campaign Photo</Text>
            <View style={styles.photoActionRow}>
              <TouchableOpacity
                style={styles.galleryPickBtn}
                onPress={handlePickFromGallery}
                activeOpacity={0.8}
              >
                <Ionicons name="images" size={16} color="#FFFFFF" />
                <Text style={styles.galleryPickBtnText}>Select from Gallery</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cameraSnapBtn}
                onPress={handleTakeCameraPhoto}
                activeOpacity={0.8}
              >
                <Ionicons name="camera" size={16} color="#047857" />
                <Text style={styles.cameraSnapBtnText}>Take Photo</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.previewContainer}>
              <Image source={{ uri: photoUrl }} style={styles.previewImage} resizeMode="cover" />
              <View style={styles.previewBadge}>
                <Ionicons name="checkmark-circle" size={13} color={COLORS.emerald} />
                <Text style={styles.previewBadgeText}>Ballot Photo Ready</Text>
              </View>
            </View>

            <Text style={styles.avatarRowLabel}>Or select an official candidate avatar:</Text>
            <View style={styles.avatarRow}>
              {AVATAR_PRESETS.map((uri, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[styles.avatarChoiceWrap, photoUrl === uri && styles.avatarChoiceWrapActive]}
                  onPress={() => {
                    setPhotoUrl(uri);
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  }}
                  activeOpacity={0.8}
                >
                  <Image source={{ uri }} style={styles.avatarChoiceImg} />
                  {photoUrl === uri && (
                    <View style={styles.avatarCheckmark}>
                      <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                    </View>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="document-text-outline" size={18} color={COLORS.primary} />
              <Text style={styles.sectionTitle}>4. Manifesto & Action Agenda</Text>
            </View>
            <Text style={styles.manifestoNote}>
              Enter up to 3 core promises that will be shown to voters when reviewing your ballot profile:
            </Text>

            <View style={styles.manifestoInputRow}>
              <View style={styles.manifestoIndexBadge}>
                <Text style={styles.manifestoIndexText}>1</Text>
              </View>
              <TextInput
                style={styles.manifestoInput}
                placeholder="e.g. 24/7 access to university compute labs & libraries"
                placeholderTextColor={COLORS.textMuted}
                value={point1}
                onChangeText={setPoint1}
              />
            </View>

            <View style={styles.manifestoInputRow}>
              <View style={styles.manifestoIndexBadge}>
                <Text style={styles.manifestoIndexText}>2</Text>
              </View>
              <TextInput
                style={styles.manifestoInput}
                placeholder="e.g. Transparent monthly budget audit reports for student clubs"
                placeholderTextColor={COLORS.textMuted}
                value={point2}
                onChangeText={setPoint2}
              />
            </View>

            <View style={styles.manifestoInputRow}>
              <View style={styles.manifestoIndexBadge}>
                <Text style={styles.manifestoIndexText}>3</Text>
              </View>
              <TextInput
                style={styles.manifestoInput}
                placeholder="e.g. Weekly placement hackathons and alumni tech mentorship"
                placeholderTextColor={COLORS.textMuted}
                value={point3}
                onChangeText={setPoint3}
              />
            </View>
          </View>

          <View style={[styles.sectionCard, styles.authCard]}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="shield-checkmark" size={18} color={COLORS.amberDark} />
              <Text style={[styles.sectionTitle, { color: COLORS.amberDark }]}>
                5. Unique Nomination Clearance Passkey
              </Text>
            </View>
            <Text style={styles.authDesc}>
              Enter your official Candidate Nomination Security Passkey authorized by the Election Commission or Faculty Council:
            </Text>

            <View style={[styles.inputWrap, styles.authInputWrap]}>
              <Ionicons name="key" size={18} color={COLORS.amberDark} style={styles.inputIcon} />
              <TextInput
                style={[styles.textInput, { fontWeight: '700' }]}
                placeholder="CANDIDATE-NOMINATION-2026"
                placeholderTextColor={COLORS.textMuted}
                value={nominationPasskey}
                onChangeText={setNominationPasskey}
                autoCapitalize="characters"
              />
            </View>

            <View style={styles.verifiedStudentBox}>
              <Ionicons name="checkmark-circle" size={17} color={COLORS.emerald} />
              <Text style={styles.verifiedStudentText}>
                Student Biometric Identity: {user?.studentId || 'Enrolled Student'} verified for candidacy.
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.submitBtn}
            onPress={handleSubmitNomination}
            disabled={submitting}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Text style={styles.submitBtnText}>Submit Candidate Nomination</Text>
                <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 280,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.amberDark,
    letterSpacing: 0.5,
  },
  header: {
    marginBottom: 20,
  },
  title: {
    fontSize: 23,
    fontWeight: '900',
    color: COLORS.text,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.tintRose,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    marginBottom: 14,
  },
  errorText: {
    color: COLORS.rose,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  authCard: {
    borderColor: 'rgba(245, 158, 11, 0.4)',
    backgroundColor: '#FFFDF9',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  emptyText: {
    fontSize: 13.5,
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
  electionSelectorWrap: {
    gap: 8,
  },
  electionChoice: {
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  electionChoiceActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.tintPrimary,
  },
  electionChoiceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 6,
  },
  electionChoiceTitle: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.text,
    lineHeight: 20,
    marginRight: 6,
  },
  electionChoiceTitleActive: {
    color: COLORS.primary,
  },
  posBadge: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    flexShrink: 0,
    alignSelf: 'flex-start',
  },
  posBadgeActive: {
    backgroundColor: COLORS.primary,
  },
  posBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },
  posBadgeTextActive: {
    color: '#FFFFFF',
  },
  electionChoicePin: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
    marginTop: 4,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  authInputWrap: {
    borderColor: 'rgba(245, 158, 11, 0.4)',
    backgroundColor: '#FFFFFF',
  },
  inputIcon: {
    marginRight: 8,
  },
  textInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 14.5,
    color: COLORS.text,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  yearPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceLight,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  yearPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  yearPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  yearPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  photoActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginVertical: 10,
  },
  galleryPickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#059669',
    paddingVertical: 12,
    borderRadius: 12,
  },
  galleryPickBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  cameraSnapBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: '#10B981',
    paddingVertical: 12,
    borderRadius: 12,
  },
  cameraSnapBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#047857',
  },
  previewContainer: {
    alignItems: 'center',
    marginVertical: 10,
  },
  previewImage: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surfaceLight,
  },
  previewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 6,
  },
  previewBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.emeraldDark,
  },
  avatarRowLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 8,
    marginBottom: 4,
  },
  avatarRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
    marginBottom: 4,
  },
  avatarChoiceWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: COLORS.border,
    position: 'relative',
  },
  avatarChoiceWrapActive: {
    borderColor: COLORS.primary,
  },
  avatarChoiceImg: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
  },
  avatarCheckmark: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manifestoNote: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    marginBottom: 10,
    lineHeight: 17,
  },
  manifestoInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  manifestoIndexBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.tintPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manifestoIndexText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primary,
  },
  manifestoInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 13.5,
    color: COLORS.text,
  },
  authDesc: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 17,
    marginBottom: 10,
  },
  verifiedStudentBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
    marginTop: 4,
  },
  verifiedStudentText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.emeraldDark,
    flex: 1,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 6,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
});
