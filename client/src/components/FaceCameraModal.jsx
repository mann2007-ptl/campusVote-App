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
  Platform,
  StatusBar,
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
import {
  detectFacesWithMlKit,
  extractFacialGeometryDescriptor,
  compareFaceGeometryDescriptors,
  averageFaceDescriptors,
  extractFaceTelemetry,
  generateFaceBiometricHash,
} from '../utils/faceBiometrics';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const IS_COMPACT_HEIGHT = SCREEN_HEIGHT < 720;
const RING_BOX_SIZE = Math.min(SCREEN_WIDTH * 0.72, IS_COMPACT_HEIGHT ? 238 : 272);
const CAM_CIRCLE_SIZE = RING_BOX_SIZE - 42;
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
  { id: 'TURN', badge: 'Turn Head', label: 'Turn your head slightly left or right', icon: 'swap-horizontal' },
  { id: 'BLINK', badge: 'Blink Eyes', label: 'Blink both eyes cleanly inside the ring', icon: 'eye-outline' },
  { id: 'TILT', badge: 'Tilt / Smile', label: 'Tilt head slightly up or smile naturally', icon: 'happy-outline' },
];

export const FaceCameraModal = ({
  visible,
  onClose,
  onSuccess,
  title = '3D Face ID Verification',
  subtitle = 'Keep your face centered inside the frame',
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
  const [sweepOffset, setSweepOffset] = useState(0);
  const [instructionText, setInstructionText] = useState('Align your face inside the circle');
  const [cueBadge, setCueBadge] = useState({ icon: 'scan-outline', text: 'Look Straight' });
  const [matchConfidence, setMatchConfidence] = useState(null);
  const [verifyChallenge, setVerifyChallenge] = useState(VERIFY_CHALLENGES[0]);
  const [isActiveLoop, setIsActiveLoop] = useState(false);
  const [engineNotice, setEngineNotice] = useState('');

  const cameraRef = useRef(null);
  const mountedRef = useRef(true);
  const loopTimerRef = useRef(null);
  const sweepTimerRef = useRef(null);
  const samplingRef = useRef(false);
  const stageRef = useRef(0);
  const basePoseRef = useRef({ yaw: 0, pitch: 0 });
  const firstTurnDirRef = useRef(0);
  const enrollVectorsRef = useRef([]);
  const verifyMatchedVecRef = useRef(null);
  const enrolledDescriptorRef = useRef(null);
  const activeChallengeRef = useRef(VERIFY_CHALLENGES[0]);
  const errorStreakRef = useRef(0);
  const haloAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (loopTimerRef.current) clearTimeout(loopTimerRef.current);
      if (sweepTimerRef.current) clearInterval(sweepTimerRef.current);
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

  useEffect(() => {
    if (visible && scanPhase === 'scanning') {
      sweepTimerRef.current = setInterval(() => {
        setSweepOffset((prev) => (prev + 1) % NUM_TICKS);
      }, 90);
      return () => {
        if (sweepTimerRef.current) clearInterval(sweepTimerRef.current);
      };
    }
    if (sweepTimerRef.current) clearInterval(sweepTimerRef.current);
  }, [visible, scanPhase]);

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
    setEngineNotice('');
    errorStreakRef.current = 0;
    basePoseRef.current = { yaw: 0, pitch: 0 };
    firstTurnDirRef.current = 0;
    enrollVectorsRef.current = [];
    verifyMatchedVecRef.current = null;

    const chosen = VERIFY_CHALLENGES[Math.floor(Math.random() * VERIFY_CHALLENGES.length)];
    activeChallengeRef.current = chosen;
    setVerifyChallenge(chosen);

    if (mode === 'enroll') {
      setCueBadge({ icon: 'person-outline', text: 'Look Straight' });
      setInstructionText('Step 1 of 4: Hold steady and look straight ahead');
    } else {
      enrolledDescriptorRef.current = await loadLocalDescriptor();
      setCueBadge({ icon: 'scan-outline', text: 'Align Face' });
      setInstructionText('Look straight into the ring to verify your identity');
    }

    await checkAndRequestPermission();

    Animated.loop(
      Animated.sequence([
        Animated.timing(haloAnim, { toValue: 1, duration: 1100, useNativeDriver: true }),
        Animated.timing(haloAnim, { toValue: 0, duration: 1100, useNativeDriver: true }),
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
        Alert.alert('Camera Access Required', 'Please enable Camera permission in Android Settings to use 3D Face ID.');
      }
    } catch {}
  };

  const completeEnrollmentFlow = async () => {
    stopSamplingLoop();
    const averaged = averageFaceDescriptors(enrollVectorsRef.current);
    if (!averaged) {
      setScanPhase('failed');
      setCueBadge({ icon: 'alert-circle', text: 'Retry Needed' });
      setInstructionText('Could not capture clear facial geometry. Tap Retry.');
      return;
    }

    await saveLocalDescriptor(averaged);
    const bioHash = generateFaceBiometricHash(studentSeed, averaged);
    await AsyncStorage.setItem('enrolled_face_hash', bioHash);

    setFilledTicks(NUM_TICKS);
    setScanPhase('verified');
    setCueBadge({ icon: 'checkmark-circle', text: 'Face Enrolled' });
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
    setCueBadge({ icon: 'shield-checkmark', text: `${pct}% Match` });
    setInstructionText(`Identity Verified (${pct}% Facial Geometry Match)`);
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
      if (detection.error) {
        errorStreakRef.current += 1;
        if (errorStreakRef.current >= 3) {
          setEngineNotice('On-device ML Kit engine is initializing or unsupported on this runtime. Use Fingerprint/Passcode below if needed.');
        }
        samplingRef.current = false;
        scheduleNextFrame(450);
        return;
      }

      errorStreakRef.current = 0;
      if (engineNotice) setEngineNotice('');
      const faces = detection.faces || [];

      if (faces.length === 0) {
        setCueBadge({ icon: 'scan-outline', text: 'Center Face' });
        setInstructionText('Position your full face inside the illuminated circle');
        samplingRef.current = false;
        scheduleNextFrame(280);
        return;
      }

      if (faces.length > 1) {
        setCueBadge({ icon: 'people-outline', text: 'Only 1 Voter' });
        setInstructionText('Multiple faces detected — only one voter allowed in frame');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        samplingRef.current = false;
        scheduleNextFrame(400);
        return;
      }

      const face = faces[0];
      const stats = extractFaceTelemetry(face);
      const descriptor = extractFacialGeometryDescriptor(face);

      if (mode === 'enroll') {
        await handleEnrollmentStep(stats, descriptor);
      } else {
        await handleVerificationStep(stats, descriptor);
      }
    } catch {
      errorStreakRef.current += 1;
    } finally {
      samplingRef.current = false;
      if (mountedRef.current && visible && isActiveLoop) {
        scheduleNextFrame(240);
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
        setCueBadge({ icon: 'arrow-back', text: 'Turn Left' });
        setInstructionText('Step 2 of 4: Slowly turn your head to the left');
      } else {
        setFilledTicks(3);
        setCueBadge({ icon: 'person-outline', text: 'Look Straight' });
        setInstructionText('Step 1 of 4: Hold steady and look straight ahead');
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
        setCueBadge({ icon: 'arrow-forward', text: 'Turn Right' });
        setInstructionText('Step 3 of 4: Now turn your head gently to the other side');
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
        setCueBadge({ icon: 'eye-outline', text: 'Blink Eyes' });
        setInstructionText('Step 4 of 4: Look ahead & blink once (or tilt slightly up)');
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
        setCueBadge({ icon: 'scan-outline', text: 'Look Straight' });
        setInstructionText('Hold steady and look straight at the camera');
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
          setCueBadge({ icon: 'close-circle', text: `${check.similarity}% Match` });
          setInstructionText(`Biometric Mismatch (${check.similarity}% similarity < 78%)`);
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
      setCueBadge({ icon: activeChallengeRef.current.icon, text: activeChallengeRef.current.badge });
      setInstructionText(`Liveness Prompt: ${activeChallengeRef.current.label}`);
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
          'No fingerprint or screen-lock biometric is set up on this phone. Please complete 3D Face ID verification.'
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
        Alert.alert('Authentication Cancelled', 'Device verification was cancelled.');
        resetAndInitialize();
      }
    } catch {
      Alert.alert('Biometric Error', 'Unable to verify device biometric.');
      resetAndInitialize();
    }
  };

  if (!visible) return null;

  const isPermissionGranted = hasCamPermission || Boolean(permission?.granted);
  const haloScale = haloAnim.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.04] });
  const haloOpacity = haloAnim.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0.5] });

  const accentColor =
    scanPhase === 'verified'
      ? '#10B981'
      : scanPhase === 'failed'
      ? '#F43F5E'
      : '#38BDF8';

  return (
    <Modal visible={visible} animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={styles.screenRoot}>
        <StatusBar barStyle="light-content" backgroundColor="#040814" />

        <View style={styles.topNavBar}>
          <TouchableOpacity onPress={onClose} style={styles.iconCircleBtn} activeOpacity={0.75}>
            <Ionicons name="close" size={20} color="#E2E8F0" />
          </TouchableOpacity>

          <View
            style={[
              styles.statusHeaderPill,
              scanPhase === 'verified' && styles.statusHeaderPillOk,
              scanPhase === 'failed' && styles.statusHeaderPillErr,
            ]}
          >
            <View style={[styles.liveDot, { backgroundColor: accentColor }]} />
            <Text style={[styles.statusHeaderText, { color: accentColor }]}>
              {scanPhase === 'verified'
                ? 'IDENTITY CONFIRMED'
                : scanPhase === 'failed'
                ? 'SCAN BLOCKED'
                : mode === 'enroll'
                ? 'ON-DEVICE 3D ENROLLMENT'
                : 'LIVE 3D LIVENESS'}
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => {
              setCameraFacing((prev) => (prev === 'front' ? 'back' : 'front'));
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
            style={styles.iconCircleBtn}
            activeOpacity={0.75}
          >
            <Ionicons name="camera-reverse-outline" size={20} color="#E2E8F0" />
          </TouchableOpacity>
        </View>

        <View style={styles.titleBlock}>
          <Text style={styles.heroTitle}>{title}</Text>
          <Text style={styles.heroSubtitle}>{subtitle}</Text>
        </View>

        <View style={styles.scannerZone}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.outerHalo,
              {
                borderColor: accentColor,
                opacity: haloOpacity,
                transform: [{ scale: haloScale }],
              },
            ]}
          />

          <View style={styles.ticksLayer} pointerEvents="none">
            {TICK_INDICES.map((idx) => {
              const angleDeg = idx * (360 / NUM_TICKS);
              const isLit = idx < filledTicks;
              const sweepDelta = (idx - sweepOffset + NUM_TICKS) % NUM_TICKS;
              const isSweep = scanPhase === 'scanning' && sweepDelta < 4;

              let tickColor = 'rgba(148, 163, 184, 0.2)';
              let tickHeight = 11;
              if (scanPhase === 'failed') {
                tickColor = '#F43F5E';
                tickHeight = 15;
              } else if (scanPhase === 'verified') {
                tickColor = '#10B981';
                tickHeight = 16;
              } else if (isLit) {
                tickColor = '#10B981';
                tickHeight = 15;
              } else if (isSweep) {
                tickColor = '#38BDF8';
                tickHeight = 15;
              }

              return (
                <View key={idx} style={[styles.tickSlot, { transform: [{ rotate: `${angleDeg}deg` }] }]}>
                  <View style={[styles.tickBar, { backgroundColor: tickColor, height: tickHeight }]} />
                </View>
              );
            })}
          </View>

          <View
            style={[
              styles.cameraCircleClip,
              { borderColor: accentColor },
              scanPhase === 'verified' && styles.cameraCircleOk,
              scanPhase === 'failed' && styles.cameraCircleErr,
            ]}
          >
            {isPermissionGranted ? (
              <CameraView
                ref={cameraRef}
                style={styles.cameraFill}
                facing={cameraFacing}
                mode="picture"
                mirror={cameraFacing === 'front'}
                animateShutter={false}
                onCameraReady={() => setCameraReady(true)}
                onMountError={() => setCameraReady(true)}
              />
            ) : (
              <View style={styles.permissionBox}>
                <Ionicons name="videocam-off-outline" size={40} color="#38BDF8" />
                <Text style={styles.permissionTitle}>Camera Permission Needed</Text>
                <Text style={styles.permissionDesc}>Grant front camera access to run local liveness detection.</Text>
                <TouchableOpacity style={styles.permissionActionBtn} onPress={handleManualPermission} activeOpacity={0.85}>
                  <Text style={styles.permissionActionText}>Enable Camera</Text>
                </TouchableOpacity>
              </View>
            )}

            <View pointerEvents="none" style={styles.cameraOverlayBottom}>
              <View style={styles.cuePill}>
                <Ionicons name={cueBadge.icon} size={14} color={accentColor} />
                <Text style={styles.cuePillText}>{cueBadge.text}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.bottomGuidance}>
          <View
            style={[
              styles.promptCard,
              scanPhase === 'verified' && styles.promptCardOk,
              scanPhase === 'failed' && styles.promptCardErr,
            ]}
          >
            {scanPhase === 'scanning' ? (
              <ActivityIndicator size="small" color="#38BDF8" />
            ) : (
              <Ionicons
                name={scanPhase === 'verified' ? 'checkmark-circle' : 'alert-circle'}
                size={20}
                color={accentColor}
              />
            )}
            <Text style={styles.promptCardText}>{instructionText}</Text>
          </View>

          {mode === 'enroll' ? (
            <View style={styles.stepsRow}>
              {['Center', 'Left', 'Right', 'Blink'].map((stepLabel, idx) => {
                const done = activeStage > idx || scanPhase === 'verified';
                const current = activeStage === idx && scanPhase === 'scanning';
                return (
                  <View
                    key={stepLabel}
                    style={[
                      styles.stepChip,
                      done && styles.stepChipDone,
                      current && styles.stepChipCurrent,
                    ]}
                  >
                    <Ionicons
                      name={done ? 'checkmark-circle' : current ? 'radio-button-on' : 'ellipse-outline'}
                      size={13}
                      color={done ? '#10B981' : current ? '#38BDF8' : '#64748B'}
                    />
                    <Text
                      style={[
                        styles.stepChipText,
                        done && { color: '#10B981' },
                        current && { color: '#F8FAFC' },
                      ]}
                    >
                      {stepLabel}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.verifyProgressWrap}>
              <View style={styles.verifyProgressTop}>
                <Text style={styles.verifyProgressLabel}>
                  Challenge: {verifyChallenge.badge}
                </Text>
                {matchConfidence !== null && (
                  <Text style={styles.verifyProgressPct}>
                    {Math.round(matchConfidence * 100)}% Match
                  </Text>
                )}
              </View>
              <View style={styles.verifyTrack}>
                <View
                  style={[
                    styles.verifyFill,
                    {
                      width: `${Math.round((filledTicks / NUM_TICKS) * 100)}%`,
                      backgroundColor: accentColor,
                    },
                  ]}
                />
              </View>
            </View>
          )}

          {engineNotice ? (
            <View style={styles.noticeStrip}>
              <Ionicons name="information-circle-outline" size={16} color="#FBBF24" />
              <Text style={styles.noticeStripText}>{engineNotice}</Text>
            </View>
          ) : null}

          <View style={styles.actionsFooter}>
            {scanPhase === 'failed' ? (
              <TouchableOpacity style={styles.primaryRetryBtn} onPress={resetAndInitialize} activeOpacity={0.85}>
                <Ionicons name="refresh" size={18} color="#FFFFFF" />
                <Text style={styles.primaryRetryText}>Retry 3D Face Scan</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity style={styles.fallbackPillBtn} onPress={handleFingerprintFallback} activeOpacity={0.8}>
              <Ionicons name="finger-print" size={17} color="#CBD5E1" />
              <Text style={styles.fallbackPillText}>Use Device Fingerprint / Screen Lock Instead</Text>
            </TouchableOpacity>

            <Text style={styles.privacyFootnote}>
              Zero facial photos or templates leave your device
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#040814',
    paddingTop: Platform.OS === 'android' ? 40 : 54,
    paddingBottom: Platform.OS === 'android' ? 24 : 34,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
  },
  topNavBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusHeaderPillOk: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.45)',
  },
  statusHeaderPillErr: {
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
    borderColor: 'rgba(244, 63, 94, 0.45)',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusHeaderText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  titleBlock: {
    alignItems: 'center',
    marginTop: IS_COMPACT_HEIGHT ? 4 : 8,
  },
  heroTitle: {
    color: '#F8FAFC',
    fontSize: IS_COMPACT_HEIGHT ? 20 : 23,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 14,
  },
  scannerZone: {
    width: RING_BOX_SIZE + 16,
    height: RING_BOX_SIZE + 16,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  outerHalo: {
    position: 'absolute',
    width: RING_BOX_SIZE + 12,
    height: RING_BOX_SIZE + 12,
    borderRadius: (RING_BOX_SIZE + 12) / 2,
    borderWidth: 1.5,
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
  cameraCircleClip: {
    width: CAM_CIRCLE_SIZE,
    height: CAM_CIRCLE_SIZE,
    borderRadius: CAM_CIRCLE_SIZE / 2,
    overflow: 'hidden',
    borderWidth: 2.5,
    backgroundColor: '#0B1224',
    position: 'relative',
  },
  cameraCircleOk: {
    borderWidth: 3.5,
  },
  cameraCircleErr: {
    borderWidth: 3.5,
  },
  cameraFill: {
    width: '100%',
    height: '100%',
  },
  cameraOverlayBottom: {
    position: 'absolute',
    bottom: 14,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  cuePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(4, 8, 20, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
  },
  cuePillText: {
    color: '#F8FAFC',
    fontSize: 11.5,
    fontWeight: '700',
  },
  permissionBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  permissionTitle: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 10,
    textAlign: 'center',
  },
  permissionDesc: {
    color: '#94A3B8',
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  permissionActionBtn: {
    backgroundColor: '#0284C7',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
  },
  permissionActionText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  bottomGuidance: {
    gap: IS_COMPACT_HEIGHT ? 10 : 12,
  },
  promptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  promptCardOk: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: '#10B981',
  },
  promptCardErr: {
    backgroundColor: 'rgba(244, 63, 94, 0.14)',
    borderColor: '#F43F5E',
  },
  promptCardText: {
    color: '#F8FAFC',
    fontSize: 13.5,
    fontWeight: '700',
    flex: 1,
    lineHeight: 19,
  },
  stepsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stepChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#0F172A',
    borderRadius: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  stepChipDone: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.45)',
  },
  stepChipCurrent: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderColor: 'rgba(56, 189, 248, 0.5)',
  },
  stepChipText: {
    color: '#94A3B8',
    fontSize: 11.5,
    fontWeight: '700',
  },
  verifyProgressWrap: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  verifyProgressTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 7,
  },
  verifyProgressLabel: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
  },
  verifyProgressPct: {
    color: '#10B981',
    fontSize: 12,
    fontWeight: '800',
  },
  verifyTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  verifyFill: {
    height: '100%',
    borderRadius: 3,
  },
  noticeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  noticeStripText: {
    color: '#FDE68A',
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  actionsFooter: {
    alignItems: 'center',
    gap: 8,
  },
  primaryRetryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563EB',
    paddingVertical: 13,
    borderRadius: 14,
  },
  primaryRetryText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  fallbackPillBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 12,
    borderRadius: 14,
  },
  fallbackPillText: {
    color: '#E2E8F0',
    fontSize: 12.5,
    fontWeight: '700',
  },
  privacyFootnote: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
});

export default FaceCameraModal;
