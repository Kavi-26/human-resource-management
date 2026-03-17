import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Dimensions,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import { Ionicons } from '@expo/vector-icons';
import { createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, addDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

const { width } = Dimensions.get('window');
const BACKEND_URL = 'http://10.144.231.117:8000';

function ResponseCard({ title, data, error }) {
  if (!data && !error) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {error ? (
        <Text style={styles.cardError}>{String(error)}</Text>
      ) : (
        <View style={{ gap: 6 }}>
          <Text style={styles.cardLine}>status: {data?.status}</Text>
          <Text style={styles.cardLine}>user_id: {data?.user_id}</Text>
        </View>
      )}
    </View>
  );
}

export default function FaceRegisterScreen({ navigation, route }) {
  const cameraRef = useRef(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [uploading, setUploading] = useState(false);
  const [facing, setFacing] = useState('front');
  const [result, setResult] = useState(null);
  const [err, setErr] = useState(null);
  const [employeeData, setEmployeeData] = useState(null);

  useEffect(() => {
    if (route.params?.employeeData) {
      setEmployeeData(route.params.employeeData);
    }
  }, [route.params]);

  if (!permission) return <View style={{ flex: 1, backgroundColor: '#fff' }} />;
  if (!permission.granted) {
    return (
      <View style={styles.permissionWrap}>
        <Ionicons name="camera" size={48} color="#2196F3" />
        <Text style={styles.permissionTitle}>Camera Permission Required</Text>
        <Text style={styles.permissionText}>
          We need access to your camera to capture face for registration.
        </Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
          <Text style={styles.primaryBtnText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const captureAndRegister = async () => {
    setErr(null);
    setResult(null);

    if (!employeeData) {
      Alert.alert('Error', 'Employee data not found. Please go back and fill the form.');
      return;
    }

    if (!cameraRef.current) return;
    setUploading(true);
    try {
      // Step 1: Capture photo
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.6,
        skipProcessing: true,
      });

      const manipulated = await ImageManipulator.manipulateAsync(
        photo.uri,
        [{ resize: { width: 700 } }],
        { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG }
      );

      // Step 2: Register face with backend
      const form = new FormData();
      form.append('user_id', employeeData.employeeId);
      form.append('file', {
        uri: manipulated.uri,
        name: `register_${Date.now()}.jpg`,
        type: 'image/jpeg',
      });

      const res = await fetch(`${BACKEND_URL}/register`, {
        method: 'POST',
        body: form,
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.detail || json?.message || 'Face registration failed');
      }

      // Step 3: Create Firebase user account
      const userCredential = await createUserWithEmailAndPassword(
        auth, 
        employeeData.email, 
        employeeData.password
      );
      const newUser = userCredential.user;

      // Step 4: Store employee data in Firestore
      const firestoreData = {
        uid: newUser.uid,
        employeeId: employeeData.employeeId,
        name: employeeData.name,
        email: employeeData.email,
        phoneNumber: employeeData.phoneNumber,
        jobRole: employeeData.jobRole,
        assignedSiteLocation: employeeData.assignedSiteLocation,
        workingSchedule: employeeData.workingSchedule,
        type: employeeData.type,
        action: employeeData.type === 'admin' ? employeeData.adminAccessApproved : true,
        adminAccessApproved: employeeData.type === 'admin' ? employeeData.adminAccessApproved : false,
        faceRegistered: true,
        faceUserId: json.user_id,
        createdAt: new Date(),
        createdBy: 'superadmin'
      };

      await addDoc(collection(db, 'users'), firestoreData);

      // Step 5: Sign out the newly created user
      await signOut(auth);

      setResult(json);
      
      Alert.alert(
        'Success!', 
        `${employeeData.type === 'admin' ? 'Admin' : 'Employee'} ${employeeData.name} has been registered successfully with ID: ${employeeData.employeeId}`,
        [
          {
            text: 'Add Another',
            onPress: () => {
              navigation.navigate('AddEmployee');
            }
          },
          {
            text: 'Done',
            onPress: () => {
              navigation.goBack();
            }
          }
        ]
      );

    } catch (e) {
      setErr(e.message || 'Registration failed');
      Alert.alert('Error', e.message || 'Registration failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: '#fff' }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color="#2196F3" />
          </TouchableOpacity>
          <View style={styles.headerTextContainer}>
            <Text style={styles.brand}>
              <Text style={styles.brandGreen}>RR THULA</Text>
              <Text style={styles.brandBlue}>SI</Text>
            </Text>
            <Text style={styles.headerTitle}>Register Face</Text>
            <Text style={styles.subTitle}>Step 2: Face Recognition Setup</Text>
          </View>
        </View>

        {/* Employee Info Card */}
        {employeeData && (
          <View style={styles.employeeInfoCard}>
            <View style={styles.employeeInfoHeader}>
              <View style={styles.employeeAvatar}>
                <Text style={styles.employeeAvatarText}>
                  {employeeData.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <View style={styles.employeeDetails}>
                <Text style={styles.employeeName}>{employeeData.name}</Text>
                <Text style={styles.employeeId}>ID: {employeeData.employeeId}</Text>
                <Text style={styles.employeeType}>
                  {employeeData.type === 'admin' ? 'Administrator' : 'Employee'}
                </Text>
              </View>
            </View>
          </View>
        )}

        <View style={styles.instructionCard}>
          <Ionicons name="information-circle" size={24} color="#2196F3" />
          <View style={styles.instructionText}>
            <Text style={styles.instructionTitle}>Face Registration Instructions</Text>
            <Text style={styles.instructionSubtext}>
              • Position your face within the frame{'\n'}
              • Ensure good lighting{'\n'}
              • Look directly at the camera{'\n'}
              • Remove glasses if possible
            </Text>
          </View>
        </View>

        <View style={styles.cameraWrap}>
          <CameraView ref={cameraRef} style={styles.camera} facing={facing}>
            <View style={styles.overlay}>
              <TouchableOpacity
                style={styles.flipBtn}
                onPress={() => setFacing((p) => (p === 'front' ? 'back' : 'front'))}
              >
                <Ionicons name="camera-reverse" size={22} color="#333" />
              </TouchableOpacity>
            </View>

            {uploading && (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="large" color="#ffffff" />
                <Text style={styles.loadingText}>Processing Registration...</Text>
              </View>
            )}

            <View style={styles.frameGuide}>
              <View style={styles.corner} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />
            </View>
          </CameraView>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.primaryBtn, uploading && styles.disabledBtn]}
            onPress={captureAndRegister}
            disabled={uploading}
          >
            {uploading ? (
              <>
                <ActivityIndicator size="small" color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.primaryBtnText}>Registering...</Text>
              </>
            ) : (
              <>
                <Ionicons name="person-add" size={18} color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.primaryBtnText}>Complete Registration</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={16} color="#2196F3" style={{ marginRight: 8 }} />
            <Text style={styles.secondaryBtnText}>Back to Form</Text>
          </TouchableOpacity>
        </View>

        <ResponseCard title="Registration Response" data={result} error={err} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  permissionWrap: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  permissionTitle: { fontSize: 24, fontWeight: '700', color: '#0F172A' },
  permissionText: { fontSize: 16, color: '#64748B', textAlign: 'center', lineHeight: 24 },

  header: { 
    flexDirection: 'row',
    alignItems: 'center', 
    paddingTop: 56, 
    paddingBottom: 20,
    paddingHorizontal: 24,
  },
  backButton: {
    padding: 10,
    marginRight: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  headerTextContainer: {
    flex: 1,
    alignItems: 'center',
    paddingRight: 44, // Offset back button width for centering
  },
  brand: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  brandGreen: { color: '#4CAF50' },
  brandBlue: { color: '#2196F3' },
  headerTitle: { marginTop: 6, fontSize: 18, color: '#2196F3', fontWeight: '700' },
  subTitle: { fontSize: 14, color: '#64748B', marginTop: 2 },

  employeeInfoCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 24,
    marginBottom: 20,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  employeeInfoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  employeeAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    borderWidth: 1,
    borderColor: '#E0E7FF',
  },
  employeeAvatarText: {
    color: '#4F46E5',
    fontWeight: '800',
    fontSize: 18,
    letterSpacing: 1,
  },
  employeeDetails: {
    flex: 1,
  },
  employeeName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  employeeId: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
    marginBottom: 6,
  },
  employeeType: {
    fontSize: 12,
    color: '#2196F3',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    fontWeight: '600',
    alignSelf: 'flex-start',
    overflow: 'hidden',
  },

  instructionCard: {
    backgroundColor: '#EFF6FF',
    marginHorizontal: 24,
    marginBottom: 20,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  instructionText: {
    flex: 1,
    marginLeft: 12,
  },
  instructionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E40AF',
    marginBottom: 8,
  },
  instructionSubtext: {
    fontSize: 14,
    color: '#3B82F6',
    lineHeight: 22,
    fontWeight: '500',
  },

  cameraWrap: { height: width * 1.15, paddingHorizontal: 24, paddingBottom: 16 },
  camera: { flex: 1, borderRadius: 24, overflow: 'hidden' },
  overlay: { position: 'absolute', right: 16, top: 16, zIndex: 10 },
  flipBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: { color: '#FFFFFF', marginTop: 12, fontSize: 16, fontWeight: '600', letterSpacing: 0.5 },

  frameGuide: {
    position: 'absolute',
    top: '18%',
    left: '12%',
    right: '12%',
    bottom: '18%',
  },
  corner: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderColor: '#4CAF50',
    borderLeftWidth: 4,
    borderTopWidth: 4,
    borderRadius: 12,
  },
  cornerTR: { right: 0, transform: [{ rotateY: '180deg' }] },
  cornerBL: { bottom: 0, transform: [{ rotateX: '180deg' }] },
  cornerBR: { right: 0, bottom: 0, transform: [{ rotateX: '180deg' }, { rotateY: '180deg' }] },

  actions: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24 },
  primaryBtn: {
    backgroundColor: '#2196F3',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    shadowColor: '#2196F3',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
  disabledBtn: { opacity: 0.7, backgroundColor: '#94A3B8', shadowOpacity: 0, elevation: 0 },
  secondaryBtn: {
    marginTop: 16,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  secondaryBtnText: { color: '#64748B', fontSize: 16, fontWeight: '700' },

  card: {
    marginHorizontal: 24,
    marginBottom: 32,
    padding: 20,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12, color: '#0F172A' },
  cardLine: { fontSize: 14, color: '#475569', marginBottom: 4, fontWeight: '500' },
  cardError: { fontSize: 14, color: '#EF4444', fontWeight: '500' },
});