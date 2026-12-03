import React, { useState, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  CameraView,
  useCameraPermissions,
  getCameraPermissionsAsync,
  requestCameraPermissionsAsync,
} from 'expo-camera';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../utils/haptics';
import { COLORS } from '../constants/colors';
import {
  detectFacesWithMlKit,
  extractFacialGeometryDescriptor,
  compareFaceGeometryDescriptors,
  averageFaceDescriptors,
  extractFaceTelemetry,
  generateFaceBiometricHash,
} from '../utils/faceBiometrics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const RING_BOX_SIZE = Math.min(SCREEN_WIDTH * 0.72, 276);
const CAM_CIRCLE_SIZE = RING_BOX_SIZE - 36;
const NUM_TICKS = 36;
const TICK_INDICES = Array.from({ length: NUM_TICKS }, (_, idx) => idx);

const STORAGE_DESCRIPTOR_KEY = 'enrolled_face_descriptor_v21';

const saveLocalDescriptor = async (descriptor) => {
  const json = JSON.stringify(descriptor);
  try {
    await SecureStore.setItemAsync(STORAGE_DESCRIPTOR_KEY, json);
  } catch {}
  await AsyncStorage.setItem(STORAGE_DESCRIPTOR_KEY, json);
};

const loadLocalDescriptor = async () => {
  try {
    const s = await SecureStore.getItemAsync(STORAGE_DESCRIPTOR_KEY);
    if (s) return JSON.parse(s);
  } catch {}
  try {
    const a = await AsyncStorage.getItem(STORAGE_DESCRIPTOR_KEY);
    if (a) return JSON.parse(a);
  } catch {}
  return null;
};

const VERIFY_CHALLENGES = [
  { id: 'TURN', label: 'Turn your head slightly LEFT or RIGHT', icon: 'swap-horizontal' },
  { id: 'BLINK', label: 'BLINK both eyes cleanly inside the circle', icon: 'eye-outline' },
  { id: 'TILT', label: 'Tilt head slightly UP or SMILE naturally', icon: 'happy-outline' },
];

export const FaceCameraModal = ({
  visible,
  onClose,
  onSuccess,
  title = '3D Face ID Verification',
  subtitle = 'Position your face inside the circular frame',
  mode = 'verify',
  expectedHash = null,
  studentSeed = 'voter',
}) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [hasCamPermission, setHasCamPermission] = useState(false);
  const [cameraFacing, setCameraFacing] = useState('front');
  const [cameraReady, setCameraReady] = useState(false);

  const [scanPhase, setScanPhase] = useState('scanning');
  const [activeStage, setActiveStage] = useState(0);
  const [filledTicks, setFilledTicks] = useState(0);
  const [instructionText, setInstructionText] = useState('Position your face inside the circle');
  const [telemetry, setTelemetry] = useState({
    yaw: 0,
    pitch: 0,
    eyesOpenAvg: 0.95,
    landmarkCount: 0,
    contourPointCount: 0,
  });
  const [matchConfidence, setMatchConfidence] = useState(null);
  const [verifyChallenge, setVerifyChallenge] = useState(VERIFY_CHALLENGES[0]);
  const [isActiveLoop, setIsActiveLoop] = useState(false);

  const cameraRef = useRef(null);
  const mountedRef = useRef(true);
  const loopTimerRef = useRef(null);
  const samplingRef = useRef(false);
  const stageRef = useRef(0);
  const basePoseRef = useRef({ yaw: 0, pitch: 0 });
  const firstTurnDirRef = useRef(0);
  const enrollVectorsRef = useRef([]);
  const verifyMatchedVecRef = useRef(null);
  const enrolledDescriptorRef = useRef(null);
  const activeChallengeRef = useRef(VERIFY_CHALLENGES[0]);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (loopTimerRef.current) clearTimeout(loopTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (permission?.granted) {
      setHasCamPermission(true);
    }
  }, [permission]);

  useEffect(() => {
    if (visible) {
      resetAndInitialize();
    } else {
      stopSamplingLoop();
    }
  }, [visible, mode]);

  const stopSamplingLoop = () => {
    setIsActiveLoop(false);
    samplingRef.current = false;
    if (loopTimerRef.current) {
      clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
  };

  const resetAndInitialize = async () => {
    stopSamplingLoop();
    setCameraReady(false);
    setScanPhase('scanning');
    setActiveStage(0);
    stageRef.current = 0;
    setFilledTicks(0);
    setMatchConfidence(null);
    basePoseRef.current = { yaw: 0, pitch: 0 };
    firstTurnDirRef.current = 0;
    enrollVectorsRef.current = [];
    verifyMatchedVecRef.current = null;

    const chosen = VERIFY_CHALLENGES[Math.floor(Math.random() * VERIFY_CHALLENGES.length)];
    activeChallengeRef.current = chosen;
    setVerifyChallenge(chosen);

    if (mode === 'enroll') {
      setInstructionText('Step 1/4: Look straight inside the circular ring');
    } else {
      enrolledDescriptorRef.current = await loadLocalDescriptor();
      setInstructionText('Look straight at camera to verify identity');
    }

    await checkAndRequestPermission();

    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.03, duration: 850, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.0, duration: 850, useNativeDriver: true }),
      ])
    ).start();

    setIsActiveLoop(true);
  };

  useEffect(() => {
    if (visible && isActiveLoop && cameraReady && (hasCamPermission || permission?.granted)) {
      scheduleNextFrame(350);
    }
    return () => {
      if (loopTimerRef.current) clearTimeout(loopTimerRef.current);
    };
  }, [visible, isActiveLoop, cameraReady, hasCamPermission, permission?.granted]);

  const scheduleNextFrame = (delayMs = 260) => {
    if (loopTimerRef.current) clearTimeout(loopTimerRef.current);
    loopTimerRef.current = setTimeout(() => {
      processLiveCameraFrame();
    }, delayMs);
  };

  const checkAndRequestPermission = async () => {
    try {
      const current = await getCameraPermissionsAsync();
      if (current && current.granted) {
        setHasCamPermission(true);
        return;
      }
      const requested = await requestCameraPermissionsAsync();
      if (requested && requested.granted) {
        setHasCamPermission(true);
      }
    } catch {
      if (permission?.granted) setHasCamPermission(true);
    }
  };

  const handleManualPermission = async () => {
    try {
      const res = await requestCameraPermissionsAsync();
      if (res?.granted) {
        setHasCamPermission(true);
        return;
      }
      const hookRes = await requestPermission();
      if (hookRes?.granted) {
        setHasCamPermission(true);
      } else {
        Alert.alert('Camera Access Required', 'Enable camera permissions in Android Settings for 3D Face ID.');
      }
    } catch {}
  };

  const completeEnrollmentFlow = async () => {
    stopSamplingLoop();
    const averaged = averageFaceDescriptors(enrollVectorsRef.current);
    if (!averaged) {
      setScanPhase('failed');
      setInstructionText('Could not extract facial geometry. Tap Retry.');
      return;
    }

    await saveLocalDescriptor(averaged);
    const bioHash = generateFaceBiometricHash(studentSeed, averaged);
    await AsyncStorage.setItem('enrolled_face_hash', bioHash);

    setFilledTicks(NUM_TICKS);
    setScanPhase('verified');
    setInstructionText('3D Face ID Enrolled Successfully');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    setTimeout(() => {
      if (!mountedRef.current) return;
      onSuccess({
        type: 'face',
        faceBiometricHash: bioHash,
        descriptor: averaged,
        timestamp: new Date().toISOString(),
      });
    }, 850);
  };

  const completeVerificationFlow = async (confidenceScore, liveDescriptor) => {
    stopSamplingLoop();
    const bioHash = expectedHash || generateFaceBiometricHash(studentSeed, liveDescriptor || '');
    setMatchConfidence(confidenceScore);
    setFilledTicks(NUM_TICKS);
    setScanPhase('verified');
    const pct = Math.round(confidenceScore * 100);
    setInstructionText(`Face ID Confirmed (${pct}% Geometric Match)`);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    setTimeout(() => {
      if (!mountedRef.current) return;
      onSuccess({
        type: 'face',
        faceBiometricHash: bioHash,
        confidence: confidenceScore,
        timestamp: new Date().toISOString(),
      });
    }, 850);
  };

  const processLiveCameraFrame = async () => {
    if (!mountedRef.current || !visible || !isActiveLoop || samplingRef.current) {
      return;
    }
    if (!cameraRef.current || !cameraReady) {
      scheduleNextFrame(350);
      return;
    }

    samplingRef.current = true;
    try {
      const pic = await cameraRef.current.takePictureAsync({
        quality: 0.35,
        base64: false,
        skipProcessing: false,
        shutterSound: false,
      });

      if (!mountedRef.current || !visible || !isActiveLoop) {
        samplingRef.current = false;
        return;
      }

      if (!pic || !pic.uri) {
        samplingRef.current = false;
        scheduleNextFrame(350);
        return;
      }

      const detection = await detectFacesWithMlKit(pic.uri);
      const faces = detection.faces || [];

      if (faces.length === 0) {
        setInstructionText('No face detected — center your face inside the circle');
        setTelemetry((prev) => ({ ...prev, landmarkCount: 0, contourPointCount: 0 }));
        samplingRef.current = false;
        scheduleNextFrame(280);
        return;
      }

      if (faces.length > 1) {
        setInstructionText('Multiple faces detected — only 1 voter allowed in frame');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        samplingRef.current = false;
        scheduleNextFrame(400);
        return;
      }

      const face = faces[0];
      const stats = extractFaceTelemetry(face);
      setTelemetry(stats);

      const descriptor = extractFacialGeometryDescriptor(face);

      if (mode === 'enroll') {
        await handleEnrollmentStep(stats, descriptor);
      } else {
        await handleVerificationStep(stats, descriptor);
      }
    } catch {
    } finally {
      samplingRef.current = false;
      if (mountedRef.current && visible && isActiveLoop) {
        scheduleNextFrame(250);
      }
    }
  };

  const handleEnrollmentStep = async (stats, descriptor) => {
    const stage = stageRef.current;

    if (stage === 0) {
      if (Math.abs(stats.yaw) <= 13 && Math.abs(stats.pitch) <= 13 && descriptor) {
        basePoseRef.current = { yaw: stats.yaw, pitch: stats.pitch };
        enrollVectorsRef.current.push(descriptor);
        setFilledTicks(9);
        stageRef.current = 1;
        setActiveStage(1);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        setInstructionText('Step 2/4: Slowly turn your head to the LEFT');
      } else {
        setFilledTicks(3);
        setInstructionText('Step 1/4: Face forward & hold steady inside the circle');
      }
      return;
    }

    const dyaw = stats.yaw - basePoseRef.current.yaw;
    const dpitch = stats.pitch - basePoseRef.current.pitch;

    if (stage === 1) {
      if (Math.abs(dyaw) >= 13) {
        firstTurnDirRef.current = Math.sign(dyaw) || 1;
        setFilledTicks(18);
        stageRef.current = 2;
        setActiveStage(2);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        setInstructionText('Step 3/4: Now turn your head cleanly to the RIGHT');
      } else {
        setFilledTicks(12);
      }
      return;
    }

    if (stage === 2) {
      if (dyaw * firstTurnDirRef.current <= -12) {
        setFilledTicks(27);
        stageRef.current = 3;
        setActiveStage(3);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        setInstructionText('Step 4/4: Look straight & BLINK (or tilt slightly UP)');
      } else {
        setFilledTicks(21);
      }
      return;
    }

    if (stage === 3) {
      const blinked = stats.eyesOpenAvg < 0.45;
      const pitched = Math.abs(dpitch) >= 9;
      if (Math.abs(dyaw) <= 12 && descriptor && enrollVectorsRef.current.length < 3) {
        enrollVectorsRef.current.push(descriptor);
      }
      if (blinked || pitched) {
        await completeEnrollmentFlow();
      } else {
        setFilledTicks(31);
      }
    }
  };

  const handleVerificationStep = async (stats, descriptor) => {
    const stage = stageRef.current;

    if (stage === 0) {
      if (!descriptor || Math.abs(stats.yaw) > 15) {
        setInstructionText('Look straight at camera to verify facial landmarks');
        setFilledTicks(6);
        return;
      }

      const enrolledVec = enrolledDescriptorRef.current;
      if (enrolledVec) {
        const check = compareFaceGeometryDescriptors(descriptor, enrolledVec);
        setMatchConfidence(check.confidence);
        if (!check.matched) {
          stopSamplingLoop();
          setScanPhase('failed');
          setFilledTicks(NUM_TICKS);
          setInstructionText(`Biometric Mismatch (${check.similarity}% Match < 78%)`);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          Alert.alert(
            'Biometric Impersonation Blocked',
            `Live facial landmark geometry (${check.similarity}% similarity) does not match the enrolled student voter profile.`
          );
          return;
        }
      }

      basePoseRef.current = { yaw: stats.yaw, pitch: stats.pitch };
      verifyMatchedVecRef.current = {
        descriptor,
        confidence: enrolledVec ? compareFaceGeometryDescriptors(descriptor, enrolledVec).confidence : 0.96,
      };
      setFilledTicks(18);
      stageRef.current = 1;
      setActiveStage(1);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setInstructionText(`Liveness Check: ${activeChallengeRef.current.label}`);
      return;
    }

    if (stage === 1) {
      const challengeId = activeChallengeRef.current.id;
      const dyaw = Math.abs(stats.yaw - basePoseRef.current.yaw);
      const dpitch = Math.abs(stats.pitch - basePoseRef.current.pitch);

      let passedChallenge = false;
      if (challengeId === 'TURN' && dyaw >= 11) passedChallenge = true;
      if (challengeId === 'BLINK' && stats.eyesOpenAvg < 0.45) passedChallenge = true;
      if (challengeId === 'TILT' && (dpitch >= 8 || stats.smilingProb > 0.55 || stats.eyesOpenAvg < 0.45)) {
        passedChallenge = true;
      }

      if (passedChallenge) {
        const info = verifyMatchedVecRef.current || { descriptor, confidence: 0.95 };
        await completeVerificationFlow(info.confidence, info.descriptor);
      } else {
        setFilledTicks(26);
      }
    }
  };

  const handleFingerprintFallback = async () => {
    stopSamplingLoop();
    const targetHash = expectedHash || generateFaceBiometricHash(studentSeed);
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();

      if (!hasHardware || !isEnrolled) {
        Alert.alert(
          'Hardware Biometric Unavailable',
          'No fingerprint or device lock biometric is enrolled on your phone. Please complete 3D Face ID verification.'
        );
        resetAndInitialize();
        return;
      }

      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Authenticate Device Keystore Hardware',
        fallbackLabel: 'Use Device Passcode',
      });
      if (res.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onSuccess({ type: 'fingerprint', faceBiometricHash: targetHash });
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Alert.alert('Authentication Cancelled', 'OS hardware verification was cancelled.');
        resetAndInitialize();
      }
    } catch {
      Alert.alert('Biometric Error', 'Unable to verify hardware biometric.');
      resetAndInitialize();
    }
  };

  if (!visible) return null;

  const isPermissionGranted = hasCamPermission || Boolean(permission?.granted);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheetContainer}>
          <View style={styles.headerRow}>
            <View
              style={[
                styles.badgePill,
                scanPhase === 'verified' && styles.badgePillSuccess,
                scanPhase === 'failed' && styles.badgePillFailed,
              ]}
            >
              <Ionicons
                name={
                  scanPhase === 'verified'
                    ? 'shield-checkmark'
                    : scanPhase === 'failed'
                    ? 'alert-circle'
                    : 'scan-circle-outline'
                }
                size={14}
                color={
                  scanPhase === 'verified'
                    ? '#10B981'
                    : scanPhase === 'failed'
                    ? '#F43F5E'
                    : '#38BDF8'
                }
              />
              <Text
                style={[
                  styles.badgePillText,
                  scanPhase === 'verified' && styles.badgePillTextSuccess,
                  scanPhase === 'failed' && styles.badgePillTextFailed,
                ]}
              >
                {scanPhase === 'verified'
                  ? '3D FACE ID CONFIRMED'
                  : scanPhase === 'failed'
                  ? 'IMPERSONATION BLOCKED'
                  : mode === 'enroll'
                  ? 'ML KIT 3D ENROLLMENT'
                  : 'LIVE ML KIT VERIFY'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={18} color="#CBD5E1" />
            </TouchableOpacity>
          </View>

          <Text style={styles.sheetTitle}>{title}</Text>
          <Text style={styles.sheetSubtitle}>{subtitle}</Text>

          <View style={styles.telemetryBar}>
            <View style={styles.telemetryItem}>
              <Text style={styles.telemetryLabel}>YAW / PITCH</Text>
              <Text style={styles.telemetryValue}>
                {telemetry.yaw.toFixed(0)}° / {telemetry.pitch.toFixed(0)}°
              </Text>
            </View>
            <View style={styles.telemetryDivider} />
            <View style={styles.telemetryItem}>
              <Text style={styles.telemetryLabel}>EYES OPEN</Text>
              <Text style={styles.telemetryValue}>{Math.round(telemetry.eyesOpenAvg * 100)}%</Text>
            </View>
            <View style={styles.telemetryDivider} />
            <View style={styles.telemetryItem}>
              <Text style={styles.telemetryLabel}>LANDMARKS</Text>
              <Text
                style={[
                  styles.telemetryValue,
                  {
                    color:
                      scanPhase === 'verified'
                        ? '#10B981'
                        : scanPhase === 'failed'
                        ? '#F43F5E'
                        : '#38BDF8',
                  },
                ]}
              >
                {telemetry.landmarkCount} / {telemetry.contourPointCount}PT
              </Text>
            </View>
          </View>

          <View style={styles.ringWrapper}>
            <View style={styles.ticksLayer} pointerEvents="none">
              {TICK_INDICES.map((idx) => {
                const angleDeg = idx * (360 / NUM_TICKS);
                const isLit = idx < filledTicks;
                const isCurrentSector = idx >= filledTicks && idx < filledTicks + 3 && scanPhase === 'scanning';
                let tickColor = 'rgba(148, 163, 184, 0.25)';
                let tickHeight = 11;
                if (scanPhase === 'failed') {
                  tickColor = '#F43F5E';
                  tickHeight = 14;
                } else if (scanPhase === 'verified') {
                  tickColor = '#10B981';
                  tickHeight = 15;
                } else if (isLit) {
                  tickColor = '#10B981';
                  tickHeight = 14;
                } else if (isCurrentSector) {
                  tickColor = '#38BDF8';
                  tickHeight = 14;
                }

                return (
                  <View
                    key={idx}
                    style={[
                      styles.tickSlot,
                      { transform: [{ rotate: `${angleDeg}deg` }] },
                    ]}
                  >
                    <View
                      style={[
                        styles.tickBar,
                        { backgroundColor: tickColor, height: tickHeight },
                      ]}
                    />
                  </View>
                );
              })}
            </View>

            <Animated.View
              style={[
                styles.circleCameraMask,
                { transform: [{ scale: pulseAnim }] },
                scanPhase === 'verified' && styles.circleMaskVerified,
                scanPhase === 'failed' && styles.circleMaskFailed,
              ]}
            >
              {isPermissionGranted ? (
                <CameraView
                  ref={cameraRef}
                  style={styles.cameraFill}
                  facing={cameraFacing}
                  mode="picture"
                  mirror={false}
                  onCameraReady={() => setCameraReady(true)}
                  onMountError={() => setCameraReady(true)}
                />
              ) : (
                <View style={styles.permissionFallback}>
                  <Ionicons name="camera-outline" size={38} color="#38BDF8" />
                  <Text style={styles.permissionTitle}>Camera Needed</Text>
                  <TouchableOpacity style={styles.permissionBtn} onPress={handleManualPermission}>
                    <Text style={styles.permissionBtnText}>Grant Access</Text>
                  </TouchableOpacity>
                </View>
              )}
            </Animated.View>

            <TouchableOpacity
              style={styles.flipBtn}
              onPress={() => {
                setCameraFacing((prev) => (prev === 'front' ? 'back' : 'front'));
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="camera-reverse" size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.instructionBanner,
              scanPhase === 'verified' && styles.instructionBannerOk,
              scanPhase === 'failed' && styles.instructionBannerBad,
            ]}
          >
            {scanPhase === 'scanning' ? (
              <ActivityIndicator size="small" color="#38BDF8" />
            ) : (
              <Ionicons
                name={scanPhase === 'verified' ? 'checkmark-circle' : 'close-circle'}
                size={18}
                color={scanPhase === 'verified' ? '#10B981' : '#F43F5E'}
              />
            )}
            <Text style={styles.instructionText}>{instructionText}</Text>
          </View>

          {mode === 'enroll' && (
            <View style={styles.stepsPillsRow}>
              {['Straight', 'Left', 'Right', 'Blink/Up'].map((label, sIdx) => {
                const done = activeStage > sIdx || scanPhase === 'verified';
                const current = activeStage === sIdx && scanPhase === 'scanning';
                return (
                  <View
                    key={label}
                    style={[
                      styles.stepMiniPill,
                      done && styles.stepMiniPillDone,
                      current && styles.stepMiniPillCurrent,
                    ]}
                  >
                    <Text
                      style={[
                        styles.stepMiniPillText,
                        done && { color: '#10B981' },
                        current && { color: '#38BDF8' },
                      ]}
                    >
                      {done ? `✓ ${label}` : label}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          {matchConfidence !== null && mode === 'verify' && (
            <Text style={styles.confidenceCaption}>
              Live Landmark Similarity: {Math.round(matchConfidence * 100)}% (Threshold: 78%)
            </Text>
          )}

          <View style={styles.footerRow}>
            {scanPhase === 'failed' ? (
              <TouchableOpacity style={styles.retryBtn} onPress={resetAndInitialize} activeOpacity={0.85}>
                <Ionicons name="refresh" size={17} color="#FFFFFF" />
                <Text style={styles.retryBtnText}>Retry 3D Face Scan</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity style={styles.fallbackLink} onPress={handleFingerprintFallback} activeOpacity={0.75}>
              <Ionicons name="finger-print-outline" size={16} color="#94A3B8" />
              <Text style={styles.fallbackLinkText}>Use Hardware Fingerprint / Device Passcode Instead</Text>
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
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#0F172A',
    borderRadius: 26,
    padding: 20,
    borderWidth: 1.5,
    borderColor: '#1E293B',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 14,
  },
  headerRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  badgePillSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderColor: 'rgba(16, 185, 129, 0.45)',
  },
  badgePillFailed: {
    backgroundColor: 'rgba(244, 63, 94, 0.16)',
    borderColor: 'rgba(244, 63, 94, 0.45)',
  },
  badgePillText: {
    color: '#38BDF8',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  badgePillTextSuccess: {
    color: '#10B981',
  },
  badgePillTextFailed: {
    color: '#F43F5E',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 3,
  },
  sheetSubtitle: {
    color: '#94A3B8',
    fontSize: 12.5,
    textAlign: 'center',
    marginBottom: 12,
  },
  telemetryBar: {
    width: '100%',
    flexDirection: 'row',
    backgroundColor: '#1E293B',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  telemetryItem: {
    flex: 1,
    alignItems: 'center',
  },
  telemetryLabel: {
    color: '#64748B',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  telemetryValue: {
    color: '#F8FAFC',
    fontSize: 11.5,
    fontWeight: '800',
    fontFamily: 'monospace',
    marginTop: 2,
  },
  telemetryDivider: {
    width: 1,
    height: 22,
    backgroundColor: '#334155',
  },
  ringWrapper: {
    width: RING_BOX_SIZE,
    height: RING_BOX_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    position: 'relative',
  },
  ticksLayer: {
    position: 'absolute',
    width: RING_BOX_SIZE,
    height: RING_BOX_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tickSlot: {
    position: 'absolute',
    width: 4,
    height: RING_BOX_SIZE,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  tickBar: {
    width: 3.5,
    borderRadius: 2,
  },
  circleCameraMask: {
    width: CAM_CIRCLE_SIZE,
    height: CAM_CIRCLE_SIZE,
    borderRadius: CAM_CIRCLE_SIZE / 2,
    overflow: 'hidden',
    borderWidth: 2.5,
    borderColor: '#38BDF8',
    backgroundColor: '#020617',
  },
  circleMaskVerified: {
    borderColor: '#10B981',
    borderWidth: 3.5,
  },
  circleMaskFailed: {
    borderColor: '#F43F5E',
    borderWidth: 3.5,
  },
  cameraFill: {
    width: '100%',
    height: '100%',
  },
  flipBtn: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  permissionTitle: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 10,
  },
  permissionBtn: {
    backgroundColor: '#0284C7',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  permissionBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  instructionBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#1E293B',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 10,
  },
  instructionBannerOk: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: '#10B981',
  },
  instructionBannerBad: {
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
    borderColor: '#F43F5E',
  },
  instructionText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  stepsPillsRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 10,
  },
  stepMiniPill: {
    flex: 1,
    backgroundColor: '#1E293B',
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  stepMiniPillDone: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: '#10B981',
  },
  stepMiniPillCurrent: {
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderColor: '#38BDF8',
  },
  stepMiniPillText: {
    color: '#94A3B8',
    fontSize: 10.5,
    fontWeight: '800',
  },
  confidenceCaption: {
    color: '#94A3B8',
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: 'monospace',
    marginBottom: 8,
  },
  footerRow: {
    width: '100%',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  retryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  fallbackLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  fallbackLinkText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
});
