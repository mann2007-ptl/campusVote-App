import React, { useState, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import Haptics from '../utils/haptics';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/colors';
import { BrandLogo } from '../components/BrandLogo';
import { FaceCameraModal } from '../components/FaceCameraModal';
import api, { updateApiUrl, testServerHealth, DEFAULT_BASE_URL, getDynamicBaseUrl, getHostIp } from '../services/api';
import { enrollDevicePasskey } from '../utils/devicePasskey';

const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Information Technology',
  'Electronics & Comm',
  'Mechanical Engineering',
  'Civil Engineering',
  'Management / BBA',
];

export default function AuthScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { user, login, register, isLoading: authLoading } = useAuth();

  const [mode, setMode] = useState(params.initialMode === 'register' ? 'register' : 'login');
  const [role, setRole] = useState(
    ['admin', 'observer', 'candidate', 'voter'].includes(params.initialRole) ? params.initialRole : 'voter'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState('Computer Science & Engineering');
  const [password, setPassword] = useState('');
  const [adminSecretKey, setAdminSecretKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [biometricEnrolled, setBiometricEnrolled] = useState(false);
  const [enrollingBio, setEnrollingBio] = useState(false);
  const [detectedBioType, setDetectedBioType] = useState('face');
  const [faceModalVisible, setFaceModalVisible] = useState(false);
  const [enrolledFaceHash, setEnrolledFaceHash] = useState(null);
  const [devicePasskey, setDevicePasskey] = useState(null);
  const [dpdpConsent, setDpdpConsent] = useState(true);

  const [settingsModal, setSettingsModal] = useState(false);
  const [serverUrl, setServerUrl] = useState(getDynamicBaseUrl());
  const [pingStatus, setPingStatus] = useState(null);
  const [pingLoading, setPingLoading] = useState(false);

  const initializedRef = useRef(false);
  useEffect(() => {
    if (!initializedRef.current) {
      if (params.initialMode) setMode(params.initialMode);
      if (params.initialRole) setRole(params.initialRole);
      initializedRef.current = true;
    }
  }, []);

  const handleEnrollBiometrics = async () => {
    if (!studentId.trim()) {
      setError('Please enter your Student Roll Number before scanning Face ID.');
      return;
    }
    setError('');
    setFaceModalVisible(true);
  };

  const handleFaceEnrollSuccess = async (bioData) => {
    setFaceModalVisible(false);
    setEnrollingBio(true);
    try {
      const passkey = await enrollDevicePasskey();
      setDevicePasskey(passkey);
      setBiometricEnrolled(true);
      setDetectedBioType(bioData?.type || 'face');
      setEnrolledFaceHash(bioData?.faceBiometricHash || null);
      if (bioData?.photoUri) {
        await AsyncStorage.setItem('voter_photo_uri', bioData.photoUri);
      }
      if (bioData?.base64) {
        await AsyncStorage.setItem('enrolled_face_base64', bioData.base64);
      }
      if (bioData?.faceBiometricHash) {
        await AsyncStorage.setItem('enrolled_face_hash', bioData.faceBiometricHash);
      }
      Alert.alert(
        'Device Passkey Bound Successfully',
        `Local liveness verified (${passkey.deviceAttestationLevel}). An ECDSA P-256 passkey has been sealed in Android Keystore — zero biometric templates are uploaded to the server.`
      );
    } finally {
      setEnrollingBio(false);
    }
  };

  useEffect(() => {
    const syncServerUrl = async () => {
      const dynamicUrl = getDynamicBaseUrl();
      const saved = await AsyncStorage.getItem('server_url');
      if (
        !saved ||
        saved.includes('exp.direct') ||
        saved.includes('expo.dev') ||
        saved.includes('192.168.') ||
        saved.includes('10.89.') ||
        saved.includes('campusvote-backend.onrender.com')
      ) {
        await AsyncStorage.setItem('server_url', dynamicUrl);
        setServerUrl(dynamicUrl);
        api.defaults.baseURL = dynamicUrl;
      } else if (saved.startsWith('http')) {
        setServerUrl(saved);
        api.defaults.baseURL = saved;
      } else {
        setServerUrl(dynamicUrl);
        api.defaults.baseURL = dynamicUrl;
      }
    };
    syncServerUrl();
  }, []);

  useEffect(() => {
    if (user) {
      router.replace('/home');
    }
  }, [user]);

  const handleTestPing = async (urlToTest) => {
    setPingLoading(true);
    setPingStatus(null);
    const res = await testServerHealth(urlToTest || serverUrl);
    setPingStatus(res);
    setPingLoading(false);
  };

  const handleSaveServerUrl = async (newUrl) => {
    const updated = await updateApiUrl(newUrl);
    setServerUrl(updated);
    await handleTestPing(updated);
  };

  const handleSubmit = async () => {
    setError('');
    const cleanEmail = email.trim();
    const cleanPass = password.trim();

    if (!cleanEmail || !cleanPass) {
      setError('Please provide your registered email and password.');
      return;
    }

    if (mode === 'register') {
      if (!name.trim() || !studentId.trim()) {
        setError(role === 'admin' ? 'Please enter your official name and commissioner ID.' : 'Please enter your full name and student roll number.');
        return;
      }
      if (role === 'admin' && !adminSecretKey.trim()) {
        setError('Please enter the Admin Security Passkey.');
        return;
      }
      if (role === 'candidate' && !adminSecretKey.trim()) {
        setError('Please enter the Candidate Nomination Passkey (CANDIDATE-NOMINATION-2026).');
        return;
      }
      if (role === 'observer' && !adminSecretKey.trim()) {
        setError('Please enter the Observer Audit Passkey (OBSERVER-AUDIT-2026).');
        return;
      }
      if (role === 'voter' && !biometricEnrolled) {
        setError(
          detectedBioType === 'face'
            ? 'Please scan your Face ID below to bind your device passkey.'
            : 'Please scan your Fingerprint below to bind your device passkey.'
        );
        return;
      }
      if (!dpdpConsent) {
        setError('DPDP Act 2023 Consent Required: Please accept the privacy consent notice below.');
        return;
      }
    }

    setLoading(true);
    let res;
    if (mode === 'register') {
      let activeKey = devicePasskey;
      if (!activeKey) {
        activeKey = await enrollDevicePasskey();
        setDevicePasskey(activeKey);
      }
      res = await register({
        name: name.trim(),
        email: cleanEmail,
        studentId: studentId.trim(),
        department,
        password: cleanPass,
        role,
        adminSecretKey: adminSecretKey.trim(),
        devicePublicKey: activeKey?.devicePublicKey || null,
        deviceAttestationLevel: activeKey?.deviceAttestationLevel || 'software-fallback',
        dpdpConsentGiven: dpdpConsent,
      });
    } else {
      res = await login(cleanEmail, cleanPass);
    }
    setLoading(false);

    if (res.success) {
      router.replace('/home');
    } else {
      const msg = res.message || 'Authentication failed.';
      if (
        msg.toLowerCase().includes('network') ||
        msg.toLowerCase().includes('fail') ||
        msg.toLowerCase().includes('timeout') ||
        msg.toLowerCase().includes('econn')
      ) {
        setError('Cannot reach election server. Please confirm Wi-Fi connection.');
      } else {
        setError(msg);
      }
    }
  };

  if (authLoading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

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
          bounces={true}
        >
          <View style={styles.topBar}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => { if (router.canGoBack()) { router.back(); } else { router.replace('/'); } }}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={18} color={COLORS.textPrimary} />
              <Text style={styles.backBtnText}>Welcome</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.settingsBtn}
              onPress={() => {
                setSettingsModal(true);
                handleTestPing();
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="settings-outline" size={14} color={COLORS.textSecondary} />
              <Text style={styles.settingsBtnText}>Server</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.header}>
            <BrandLogo size="medium" showTagline={true} />
            <Text style={styles.title}>
              {mode === 'login'
                ? (role === 'admin'
                    ? 'Election Commission Portal'
                    : role === 'observer'
                    ? 'Observer & Tribunal Portal'
                    : role === 'candidate'
                    ? 'Candidate Sign In'
                    : 'Sign In to CampusVote')
                : (role === 'admin'
                    ? 'Create Commission Identity'
                    : role === 'observer'
                    ? 'Register Observer Auditor'
                    : role === 'candidate'
                    ? 'Register Candidate Identity'
                    : 'Create Voter Identity')}
            </Text>
            <Text style={styles.subtitle}>
              {mode === 'login'
                ? (role === 'observer'
                    ? 'Inspect Merkle ledgers, co-approve lifecycle actions & resolve tribunal disputes'
                    : role === 'candidate'
                    ? 'Access candidate dashboard, manage election manifesto & monitor campaign'
                    : 'Access secure institutional portal & verifiable election ecosystem')
                : (role === 'observer'
                    ? 'Independent faculty/student auditor for 2-of-N governance & ledger verification'
                    : role === 'candidate'
                    ? 'Certify student candidacy with official nomination passkey & vetting'
                    : 'Bind your 3D Face ID passkey for zero-knowledge college elections')}
            </Text>
          </View>

          <View style={styles.roleGrid}>
            <TouchableOpacity
              style={[styles.roleGridTab, role === 'voter' && styles.roleTabActive]}
              onPress={() => {
                setRole('voter');
                setError('');
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name="school-outline"
                size={16}
                color={role === 'voter' ? COLORS.primary : COLORS.textSecondary}
              />
              <Text style={[styles.roleText, role === 'voter' && styles.roleTextActive]}>
                Student Voter
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.roleGridTab, role === 'candidate' && styles.roleTabActiveCandidate]}
              onPress={() => {
                setRole('candidate');
                setError('');
                if (!adminSecretKey) setAdminSecretKey('CANDIDATE-NOMINATION-2026');
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name="ribbon-outline"
                size={16}
                color={role === 'candidate' ? COLORS.emeraldDark : COLORS.textSecondary}
              />
              <Text style={[styles.roleText, role === 'candidate' && styles.roleTextActiveCandidate]}>
                Candidate
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.roleGridTab, role === 'admin' && styles.roleTabActiveAdmin]}
              onPress={() => {
                setRole('admin');
                setError('');
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={16}
                color={role === 'admin' ? COLORS.amberDark : COLORS.textSecondary}
              />
              <Text style={[styles.roleText, role === 'admin' && styles.roleTextActiveAdmin]}>
                Commission
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.roleGridTab, role === 'observer' && styles.roleTabActiveObserver]}
              onPress={() => {
                setRole('observer');
                setError('');
                if (!adminSecretKey) setAdminSecretKey('OBSERVER-AUDIT-2026');
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name="eye-outline"
                size={16}
                color={role === 'observer' ? COLORS.teal : COLORS.textSecondary}
              />
              <Text style={[styles.roleText, role === 'observer' && styles.roleTextActiveObserver]}>
                Observer Auditor
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.modeContainer}>
            <TouchableOpacity
              style={[styles.modeTab, mode === 'login' && styles.modeTabActive]}
              onPress={() => {
                setMode('login');
                setError('');
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.modeText, mode === 'login' && styles.modeTextActive]}>
                Sign In
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeTab, mode === 'register' && styles.modeTabActive]}
              onPress={() => {
                setMode('register');
                setError('');
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.modeText, mode === 'register' && styles.modeTextActive]}>
                Register Identity
              </Text>
            </TouchableOpacity>
          </View>

          {error ? (
            <TouchableOpacity
              style={styles.errorBox}
              onPress={() => {
                if (error.includes('server') || error.includes('Wi-Fi')) {
                  setSettingsModal(true);
                  handleTestPing();
                }
              }}
              activeOpacity={error.includes('server') || error.includes('Wi-Fi') ? 0.7 : 1}
            >
              <Ionicons name="alert-circle" size={17} color={COLORS.rose} />
              <Text style={styles.errorText}>
                {error}
                {error.includes('server') ? ' Tap to configure server IP.' : ''}
              </Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.formCard}>
            {mode === 'register' && (
              <>
                <Text style={styles.fieldLabel}>
                  {role === 'admin' ? 'Commissioner Full Name' : role === 'candidate' ? 'Candidate Full Name' : 'Full Name'}
                </Text>
                <View style={styles.inputContainer}>
                  <Ionicons name="person-outline" size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.textInput}
                    placeholder={role === 'admin' ? 'Prof. Sarah Jenkins' : role === 'candidate' ? 'Aarav Mehta' : 'Aarav Sharma'}
                    placeholderTextColor={COLORS.textMuted}
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                  />
                </View>

                <Text style={styles.fieldLabel}>
                  {role === 'admin' ? 'Staff Authorization ID' : role === 'candidate' ? 'Candidate Roll Number' : 'Student Roll Number'}
                </Text>
                <View style={styles.inputContainer}>
                  <Ionicons name="id-card-outline" size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
                  <TextInput
                    style={styles.textInput}
                    placeholder={role === 'admin' ? 'EC-2026-ADM' : 'CS-2026-042'}
                    placeholderTextColor={COLORS.textMuted}
                    value={studentId}
                    onChangeText={setStudentId}
                    autoCapitalize="characters"
                  />
                </View>

                <Text style={styles.fieldLabel}>Department / School Eligibility</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.deptScroll}>
                  {DEPARTMENTS.map((dept) => (
                    <TouchableOpacity
                      key={dept}
                      style={[styles.deptChip, department === dept && styles.deptChipActive]}
                      onPress={() => setDepartment(dept)}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.deptChipText, department === dept && styles.deptChipTextActive]}>
                        {dept}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {role === 'admin' && (
                  <>
                    <Text style={styles.fieldLabel}>Admin Authorization Passkey</Text>
                    <View style={[styles.inputContainer, styles.adminInputContainer]}>
                      <Ionicons name="key-outline" size={18} color={COLORS.amber} style={styles.inputIcon} />
                      <TextInput
                        style={styles.textInput}
                        placeholder="Enter secret authorization passkey"
                        placeholderTextColor={COLORS.textMuted}
                        value={adminSecretKey}
                        onChangeText={setAdminSecretKey}
                        secureTextEntry
                      />
                    </View>
                  </>
                )}

                {role === 'observer' && (
                  <>
                    <Text style={styles.fieldLabel}>Observer Audit Clearance Passkey</Text>
                    <View style={[styles.inputContainer, styles.observerInputContainer]}>
                      <Ionicons name="eye-outline" size={18} color={COLORS.teal} style={styles.inputIcon} />
                      <TextInput
                        style={styles.textInput}
                        placeholder="OBSERVER-AUDIT-2026"
                        placeholderTextColor={COLORS.textMuted}
                        value={adminSecretKey}
                        onChangeText={setAdminSecretKey}
                        autoCapitalize="characters"
                      />
                    </View>
                  </>
                )}

                {role === 'candidate' && (
                  <>
                    <Text style={styles.fieldLabel}>Candidate Nomination Clearance Passkey</Text>
                    <View style={[styles.inputContainer, styles.candidateInputContainer]}>
                      <Ionicons name="ribbon-outline" size={18} color={COLORS.emeraldDark} style={styles.inputIcon} />
                      <TextInput
                        style={styles.textInput}
                        placeholder="CANDIDATE-NOMINATION-2026"
                        placeholderTextColor={COLORS.textMuted}
                        value={adminSecretKey}
                        onChangeText={setAdminSecretKey}
                        autoCapitalize="characters"
                      />
                    </View>
                  </>
                )}
              </>
            )}

            <Text style={styles.fieldLabel}>
              {role === 'admin' ? 'Official Campus Email' : 'College Email Address'}
            </Text>
            <View style={styles.inputContainer}>
              <Ionicons name="mail-outline" size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder={role === 'admin' ? 'commissioner@campus.edu' : 'student@campus.edu'}
                placeholderTextColor={COLORS.textMuted}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <Text style={styles.fieldLabel}>Password</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="lock-closed-outline" size={18} color={COLORS.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.textInput}
                placeholder="Enter password"
                placeholderTextColor={COLORS.textMuted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />
            </View>

            {mode === 'register' && role === 'voter' && (
              <View style={[styles.bioEnrollCard, biometricEnrolled && styles.bioEnrollCardSuccess]}>
                <View style={styles.bioEnrollTop}>
                  <View style={[styles.bioIconWrap, biometricEnrolled && styles.bioIconWrapSuccess]}>
                    <Ionicons
                      name={biometricEnrolled ? 'checkmark-circle' : detectedBioType === 'face' ? 'scan' : 'finger-print'}
                      size={22}
                      color={biometricEnrolled ? COLORS.emerald : COLORS.primary}
                    />
                  </View>
                  <View style={styles.bioEnrollTextCol}>
                    <View style={styles.bioBadgeRow}>
                      <Text style={styles.bioEnrollTitle}>
                        {biometricEnrolled
                          ? 'Device Passkey Bound (ECDSA P-256)'
                          : 'On-Device Biometric Passkey'}
                      </Text>
                      <View style={[styles.bioMiniBadge, biometricEnrolled ? styles.bioMiniBadgeSuccess : styles.bioMiniBadgePending]}>
                        <Text style={[styles.bioMiniBadgeText, biometricEnrolled ? styles.bioMiniBadgeTextSuccess : styles.bioMiniBadgeTextPending]}>
                          {biometricEnrolled
                            ? (devicePasskey?.deviceAttestationLevel === 'hardware-keystore' ? 'TEE KEYSTORE' : 'FALLBACK KEY')
                            : 'ZERO UPLOAD'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.bioEnrollSubtitle}>
                      {biometricEnrolled
                        ? `Private signing key sealed on-device for ${studentId.trim() || 'voter ID'}. Zero face vectors stored on server.`
                        : 'Verify liveness locally to bind an ECDSA P-256 passkey inside Android Keystore. No face data leaves your phone.'}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.bioScanActionBtn, biometricEnrolled && styles.bioScanActionBtnSuccess]}
                  onPress={handleEnrollBiometrics}
                  disabled={enrollingBio}
                  activeOpacity={0.8}
                >
                  {enrollingBio ? (
                    <ActivityIndicator size="small" color={COLORS.white} />
                  ) : (
                    <>
                      <Ionicons
                        name={biometricEnrolled ? 'checkmark-done' : (detectedBioType === 'face' ? 'scan-outline' : 'finger-print-outline')}
                        size={16}
                        color={biometricEnrolled ? COLORS.emeraldDark : COLORS.white}
                      />
                      <Text style={[styles.bioScanActionBtnText, biometricEnrolled && styles.bioScanActionBtnTextSuccess]}>
                        {biometricEnrolled ? 'Re-bind Device Passkey' : 'Verify & Bind Device Passkey'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {mode === 'register' && (
              <TouchableOpacity
                style={[styles.dpdpConsentCard, dpdpConsent && styles.dpdpConsentCardActive]}
                onPress={() => setDpdpConsent(!dpdpConsent)}
                activeOpacity={0.85}
              >
                <Ionicons
                  name={dpdpConsent ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={dpdpConsent ? COLORS.primary : COLORS.textSecondary}
                />
                <View style={styles.dpdpConsentTextWrap}>
                  <Text style={styles.dpdpConsentTitle}>DPDP Act 2023 Informed Privacy Consent</Text>
                  <Text style={styles.dpdpConsentDesc}>
                    I consent to CampusVote binding an anonymous device public key to my Roll Number strictly for election eligibility. Zero raw facial data is transmitted or stored on the server.
                  </Text>
                </View>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                styles.submitButton,
                role === 'admin' && styles.submitButtonAdmin,
                role === 'observer' && styles.submitButtonObserver,
                role === 'candidate' && styles.submitButtonCandidate,
              ]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.white} size="small" />
              ) : (
                <>
                  <Text style={styles.submitButtonText}>
                    {mode === 'login'
                      ? (role === 'admin'
                          ? 'Authorize Commissioner Access'
                          : role === 'observer'
                          ? 'Sign In as Observer Auditor'
                          : role === 'candidate'
                          ? 'Sign In as Candidate'
                          : 'Sign In to CampusVote')
                      : (role === 'admin'
                          ? 'Create Commissioner Account'
                          : role === 'observer'
                          ? 'Create Observer Auditor Account'
                          : role === 'candidate'
                          ? 'Complete Candidate Registration'
                          : 'Complete Voter Registration')}
                  </Text>
                  <Ionicons name="arrow-forward" size={17} color={COLORS.white} />
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={settingsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setSettingsModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleWrap}>
                <Ionicons name="server" size={18} color={COLORS.primary} />
                <Text style={styles.modalTitle}>Server Connection Settings</Text>
              </View>
              <TouchableOpacity onPress={() => setSettingsModal(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={18} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalDesc}>
              CampusVote automatically detects your computer's local Wi-Fi IP address. You can adjust the endpoint if needed.
            </Text>

            <Text style={styles.modalInputLabel}>API Base URL</Text>
            <View style={styles.modalInputWrap}>
              <TextInput
                style={styles.modalInput}
                value={serverUrl}
                onChangeText={setServerUrl}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="https://campusvote-app-1.onrender.com/api"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>

            {pingStatus && (
              <View style={[styles.pingResultBox, pingStatus.success ? styles.pingSuccess : styles.pingFail]}>
                <Ionicons
                  name={pingStatus.success ? 'checkmark-circle' : 'alert-circle'}
                  size={16}
                  color={pingStatus.success ? COLORS.emerald : COLORS.rose}
                />
                <Text style={[styles.pingResultText, pingStatus.success ? styles.pingTextSuccess : styles.pingTextFail]}>
                  {pingStatus.message}
                </Text>
              </View>
            )}

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => handleTestPing(serverUrl)}
                disabled={pingLoading}
                activeOpacity={0.7}
              >
                <Ionicons name="pulse" size={15} color={COLORS.textSecondary} />
                <Text style={styles.modalCancelBtnText}>Test Ping</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSaveBtn}
                onPress={async () => {
                  await handleSaveServerUrl(serverUrl);
                  setSettingsModal(false);
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.modalSaveBtnText}>Save & Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <FaceCameraModal
        visible={faceModalVisible}
        onClose={() => setFaceModalVisible(false)}
        onSuccess={handleFaceEnrollSuccess}
        title="3D Face ID Enrollment"
        subtitle={`Follow the 3D circular ring prompts for ${studentId.trim() || 'Voter ID'}`}
        mode="enroll"
        studentSeed={studentId.trim() || email.trim() || 'voter'}
      />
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
  centerContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 48,
    paddingBottom: 280,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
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
  settingsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  settingsBtnText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 23,
    fontWeight: '900',
    color: COLORS.text,
    textAlign: 'center',
    marginTop: 14,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 16,
  },
  roleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  roleGridTab: {
    width: '48.8%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  roleContainer: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  roleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  roleTabActive: {
    backgroundColor: COLORS.tintPrimary,
    borderColor: COLORS.primary,
  },
  roleTabActiveCandidate: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: COLORS.emeraldDark,
  },
  roleTabActiveAdmin: {
    backgroundColor: COLORS.tintAmber,
    borderColor: COLORS.amberDark,
  },
  roleTabActiveObserver: {
    backgroundColor: COLORS.tintTeal,
    borderColor: COLORS.teal,
  },
  roleTextActiveObserver: {
    color: COLORS.teal,
    fontWeight: '800',
  },
  deptScroll: {
    marginBottom: 12,
  },
  deptChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceLight,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  deptChipActive: {
    backgroundColor: COLORS.tintPrimary,
    borderColor: COLORS.primary,
  },
  deptChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  deptChipTextActive: {
    color: COLORS.primary,
  },
  observerInputContainer: {
    borderColor: '#99F6E4',
    backgroundColor: COLORS.tintTeal,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  roleTextActive: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  roleTextActiveCandidate: {
    color: COLORS.emeraldDark,
    fontWeight: '800',
  },
  roleTextActiveAdmin: {
    color: COLORS.amberDark,
    fontWeight: '800',
  },
  modeContainer: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 3,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 9,
  },
  modeTabActive: {
    backgroundColor: COLORS.primary,
  },
  modeText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modeTextActive: {
    color: COLORS.white,
    fontWeight: '800',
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
    lineHeight: 18,
  },
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  fieldLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
    marginLeft: 2,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  adminInputContainer: {
    borderColor: 'rgba(245, 158, 11, 0.35)',
    backgroundColor: 'rgba(254, 243, 199, 0.2)',
  },
  candidateInputContainer: {
    borderColor: 'rgba(16, 185, 129, 0.35)',
    backgroundColor: 'rgba(236, 253, 245, 0.3)',
  },
  inputIcon: {
    marginRight: 8,
  },
  textInput: {
    flex: 1,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 15.5,
  },
  bioEnrollCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  bioEnrollCardSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.05)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  bioEnrollTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  bioIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bioIconWrapSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  bioEnrollTextCol: {
    flex: 1,
  },
  bioBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  bioEnrollTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  bioMiniBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  bioMiniBadgePending: {
    backgroundColor: '#EEF2FF',
  },
  bioMiniBadgeSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  bioMiniBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  bioMiniBadgeTextPending: {
    color: COLORS.primary,
  },
  bioMiniBadgeTextSuccess: {
    color: COLORS.emeraldDark,
  },
  bioEnrollSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  bioScanActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    borderRadius: 10,
  },
  bioScanActionBtnSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  bioScanActionBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.white,
  },
  bioScanActionBtnTextSuccess: {
    color: COLORS.emeraldDark,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 4,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  submitButtonAdmin: {
    backgroundColor: COLORS.amberDark,
    shadowColor: COLORS.amberDark,
  },
  submitButtonObserver: {
    backgroundColor: COLORS.teal,
    shadowColor: COLORS.teal,
  },
  submitButtonCandidate: {
    backgroundColor: COLORS.emeraldDark,
    shadowColor: COLORS.emeraldDark,
  },
  submitButtonText: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  modalCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 14,
    elevation: 6,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginBottom: 14,
  },
  modalInputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
  },
  modalInputWrap: {
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  modalInput: {
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    fontFamily: 'monospace',
  },
  pingResultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    marginBottom: 14,
  },
  pingSuccess: {
    backgroundColor: COLORS.tintEmerald,
  },
  pingFail: {
    backgroundColor: COLORS.tintRose,
  },
  pingResultText: {
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  pingTextSuccess: {
    color: COLORS.emerald,
  },
  pingTextFail: {
    color: COLORS.rose,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceLight,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalCancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modalSaveBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  modalSaveBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
  },
  dpdpConsentCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  dpdpConsentCardActive: {
    backgroundColor: '#EEF2FF',
    borderColor: '#C7D2FE',
  },
  dpdpConsentTextWrap: {
    flex: 1,
  },
  dpdpConsentTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 3,
  },
  dpdpConsentDesc: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
});
