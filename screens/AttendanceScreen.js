import React, { useRef, useState, useEffect } from 'react';
import { 
  View, 
  TouchableOpacity, 
  ActivityIndicator, 
  Alert, 
  Text, 
  StyleSheet,
  StatusBar,
  Dimensions
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Location from 'expo-location';
import { collection, addDoc, Timestamp, query, where, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthProvider';
import { WebView } from 'react-native-webview';

const { width, height } = Dimensions.get('window');

// Replace with your actual FastAPI server URL
const FASTAPI_BASE_URL = 'http://10.254.54.117:8000'; // Change to your server IP/domain
const ALLOWED_RADIUS_METERS = 100; // 100 meters allowed radius

export default function AttendanceScreen({ route }) {
  const { user } = useAuth();
  const { employeeData, adminProfile } = route.params || {};
  
  const [permission, requestPermission] = useCameraPermissions();
  const [uploading, setUploading] = useState(false);
  const [facing, setFacing] = useState('front');
  const [currentLocation, setCurrentLocation] = useState(null);
  const [workSiteLocation, setWorkSiteLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(true);
  const [distance, setDistance] = useState(null);
  const [locationPermissionGranted, setLocationPermissionGranted] = useState(false);
  const [employeeInfo, setEmployeeInfo] = useState(null);
  
  const cameraRef = useRef(null);

  useEffect(() => {
    initializeLocationAndEmployee();
  }, []);

  const initializeLocationAndEmployee = async () => {
    try {
      await Promise.all([
        requestLocationPermission(),
        fetchEmployeeInfo()
      ]);
    } catch (error) {
      console.error('Initialization error:', error);
      setLocationLoading(false);
    }
  };

  const requestLocationPermission = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        setLocationPermissionGranted(true);
        await getCurrentLocation();
      } else {
        Alert.alert(
          'Location Permission Required',
          'Location access is required to verify you are at the correct work site before marking attendance.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Try Again', onPress: requestLocationPermission }
          ]
        );
      }
    } catch (error) {
      console.error('Location permission error:', error);
      Alert.alert('Error', 'Failed to request location permission.');
    }
  };

  const fetchEmployeeInfo = async () => {
    try {
      let targetEmployeeData = employeeData;
      
      // If no employee data provided, fetch current user's data
      if (!targetEmployeeData && user) {
        const usersQuery = query(
          collection(db, 'users'),
          where('uid', '==', user.uid)
        );
        const snapshot = await getDocs(usersQuery);
        
        if (!snapshot.empty) {
          targetEmployeeData = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
        }
      }

      if (targetEmployeeData?.assignedSiteLocation) {
        // Parse the location string (format: "lat, lng")
        const locationParts = targetEmployeeData.assignedSiteLocation.split(',');
        if (locationParts.length === 2) {
          const latitude = parseFloat(locationParts[0].trim());
          const longitude = parseFloat(locationParts[1].trim());
          
          setWorkSiteLocation({ latitude, longitude });
          setEmployeeInfo(targetEmployeeData);
        } else {
          Alert.alert('Error', 'Invalid work site location format in employee profile.');
        }
      } else {
        Alert.alert('Error', 'No assigned site location found for this employee.');
      }
    } catch (error) {
      console.error('Error fetching employee info:', error);
      Alert.alert('Error', 'Failed to fetch employee information.');
    }
  };

  const getCurrentLocation = async () => {
    try {
      setLocationLoading(true);
      
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const currentCoords = location.coords;
      setCurrentLocation(currentCoords);
      
      // Calculate distance if work site location is available
      if (workSiteLocation) {
        const dist = getDistance(
          workSiteLocation.latitude,
          workSiteLocation.longitude,
          currentCoords.latitude,
          currentCoords.longitude
        );
        setDistance(dist);
      }
      
    } catch (error) {
      console.error('Location error:', error);
      Alert.alert('Error', 'Failed to get your current location. Please try again.');
    } finally {
      setLocationLoading(false);
    }
  };

  // Haversine formula to calculate distance between two lat-lng points
  const getDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(Δφ / 2) ** 2 +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  };

  const handleCapture = async () => {
    // Check if location services are ready
    if (!locationPermissionGranted) {
      Alert.alert('Location Required', 'Please grant location permission to mark attendance.');
      return;
    }

    if (locationLoading) {
      Alert.alert('Please Wait', 'Still determining your location. Please try again in a moment.');
      return;
    }

    if (!currentLocation || !workSiteLocation) {
      Alert.alert('Location Error', 'Unable to determine your location or work site location. Please refresh and try again.');
      return;
    }

    if (distance === null) {
      Alert.alert('Distance Unknown', 'Could not calculate distance from work site. Please refresh location and try again.');
      return;
    }

    // Check if employee is within allowed radius
    if (distance > ALLOWED_RADIUS_METERS) {
      Alert.alert(
        'Too Far From Work Site', 
        `You are ${Math.round(distance)} meters away from the work site. Please move closer (within ${ALLOWED_RADIUS_METERS} meters) to mark attendance.`,
        [
          { text: 'Refresh Location', onPress: getCurrentLocation },
          { text: 'OK' }
        ]
      );
      return;
    }

    if (cameraRef.current) {
      setUploading(true);
      try {
        // Take photo
        const photo = await cameraRef.current.takePictureAsync({ 
          quality: 0.8, 
          skipProcessing: true 
        });

        // Resize and compress image for face recognition
        const manipulated = await ImageManipulator.manipulateAsync(
          photo.uri,
          [{ resize: { width: 800 } }],
          { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
        );

        // Prepare form data for face matching API
        const formData = new FormData();
        formData.append('file', {
          uri: manipulated.uri,
          type: 'image/jpeg',
          name: `attendance_${Date.now()}.jpg`,
        });

        console.log('Sending image for face matching...');

        // Send to your FastAPI face matching endpoint
        const faceMatchResponse = await fetch(`${FASTAPI_BASE_URL}/match`, {
          method: 'POST',
          body: formData,
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        });

        const faceMatchData = await faceMatchResponse.json();
        console.log('Face match response:', faceMatchData);

        if (!faceMatchResponse.ok) {
          throw new Error(faceMatchData.detail || 'Face recognition failed');
        }

        if (faceMatchData.matched) {
          // Face matched successfully
          const userId = faceMatchData.user_id;
          const confidence = faceMatchData.confidence;

          console.log(`Face matched! User ID: ${userId}, Confidence: ${confidence}`);

          // Upload image to Cloudinary for record keeping
          const cloudinaryData = new FormData();
          cloudinaryData.append('file', {
            uri: manipulated.uri,
            type: 'image/jpeg',
            name: `attendance_${userId}_${Date.now()}.jpg`,
          });
          cloudinaryData.append('upload_preset', 'attendance_upload');

          const cloudinaryResponse = await fetch('https://api.cloudinary.com/v1_1/dopqbv7id/image/upload', {
            method: 'POST',
            body: cloudinaryData,
          });

          const cloudinaryResult = await cloudinaryResponse.json();
          console.log('Cloudinary response:', cloudinaryResult);

          let downloadURL = null;
          if (cloudinaryResult.secure_url) {
            downloadURL = cloudinaryResult.secure_url;
          }

          // Get current date string
          const currentDate = new Date().toISOString().split('T')[0];

          // Save attendance record to Firestore
          const attendanceData = {
            userId: userId,
            employeeId: employeeInfo?.employeeId,
            employeeName: employeeInfo?.name,
            photoUrl: downloadURL,
            status: 'Present',
            confidence: confidence,
            timestamp: Timestamp.now(),
            date: currentDate,
            assignedSiteLocation: employeeInfo?.assignedSiteLocation,
            jobRole: employeeInfo?.jobRole,
            location: {
              latitude: currentLocation.latitude,
              longitude: currentLocation.longitude
            },
            workSiteLocation: workSiteLocation,
            distanceFromSite: distance,
            matchedAt: new Date().toISOString(),
            markedByCamera: true
          };

          // Add to main attendance collection
          await addDoc(collection(db, 'attendance'), attendanceData);

          // Create date-wise collection under assignedSiteLocation
          if (employeeInfo?.assignedSiteLocation) {
            const siteLocationPath = `siteLocations/${employeeInfo.assignedSiteLocation}/dates/${currentDate}/attendance`;
            await addDoc(collection(db, siteLocationPath), attendanceData);
          }

          Alert.alert(
            'Attendance Marked Successfully!', 
            `Welcome ${employeeInfo?.name || 'Employee'}!\n\nUser ID: ${userId}\nConfidence: ${(confidence * 100).toFixed(1)}%\nDistance from site: ${Math.round(distance)}m\n\nYour attendance has been recorded.`,
            [{ text: 'OK', style: 'default' }]
          );

        } else {
          // Face not recognized
          Alert.alert(
            'Face Not Recognized', 
            'Your face could not be matched with any registered user. Please ensure you are registered in the system or contact your administrator.',
            [
              { text: 'Try Again', style: 'default' },
              { text: 'Cancel', style: 'cancel' }
            ]
          );
        }

      } catch (error) {
        console.error('Attendance marking error:', error);
        
        let errorMessage = 'An error occurred while marking attendance.';
        
        if (error.message.includes('Face processing error')) {
          errorMessage = 'No face detected in the image. Please ensure your face is clearly visible and try again.';
        } else if (error.message.includes('Network')) {
          errorMessage = 'Network error. Please check your internet connection and try again.';
        } else if (error.message.includes('Face recognition failed')) {
          errorMessage = 'Face recognition service is currently unavailable. Please try again later.';
        }

        Alert.alert('Error', errorMessage);
      } finally {
        setUploading(false);
      }
    }
  };

  // Generate map HTML to show current location vs work site
  const createMapHTML = () => {
    if (!workSiteLocation || !currentLocation) return '<html><body><div>Loading map...</div></body></html>';
    
    const siteLat = workSiteLocation.latitude;
    const siteLng = workSiteLocation.longitude;
    const currentLat = currentLocation.latitude;
    const currentLng = currentLocation.longitude;

    return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Attendance Location</title>
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <style>
            body { margin: 0; padding: 0; }
            #map { height: 100vh; width: 100vw; }
        </style>
    </head>
    <body>
        <div id="map"></div>
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <script>
            const map = L.map('map').setView([${siteLat}, ${siteLng}], 16);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19,
                attribution: '© OpenStreetMap'
            }).addTo(map);

            // Work Site Marker (Red)
            L.marker([${siteLat}, ${siteLng}], {
                icon: L.icon({
                    iconUrl: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#2196F3" width="30" height="30"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>'),
                    iconSize: [30, 30], iconAnchor: [15, 30]
                })
            }).addTo(map).bindPopup('🏢 Work Site Location').openPopup();

            // Radius circle around work site
            L.circle([${siteLat}, ${siteLng}], {
                color: '${distance <= ALLOWED_RADIUS_METERS ? '#4CAF50' : '#F44336'}', 
                fillColor: '${distance <= ALLOWED_RADIUS_METERS ? '#4CAF50' : '#F44336'}', 
                fillOpacity: 0.15,
                radius: ${ALLOWED_RADIUS_METERS}
            }).addTo(map);

            // Current Location Marker (Green/Red based on distance)
            L.marker([${currentLat}, ${currentLng}], {
                icon: L.icon({
                    iconUrl: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${distance <= ALLOWED_RADIUS_METERS ? '#4CAF50' : '#F44336'}" width="25" height="25"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>'),
                    iconSize: [25, 25], iconAnchor: [12, 25]
                })
            }).addTo(map).bindPopup('📍 Your Current Location');
        </script>
    </body>
    </html>`;
  };

  if (!permission) return <View />;
  
  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
        
        <View style={styles.header}>
          <Text style={styles.logo}>
            <Text style={styles.logoGreen}>RR THULA</Text>
            <Text style={styles.logoBlue}>SI</Text>
          </Text>
          <Text style={styles.tagline}>Attendance Camera</Text>
        </View>

        <View style={styles.permissionContainer}>
          <View style={styles.permissionIcon}>
            <Text style={styles.permissionIconText}>📷</Text>
          </View>
          <Text style={styles.permissionTitle}>Camera Permission Required</Text>
          <Text style={styles.permissionText}>
            We need access to your camera to capture attendance photos
          </Text>
          <TouchableOpacity 
            style={styles.permissionButton} 
            onPress={requestPermission}
          >
            <Text style={styles.permissionButtonText}>Grant Permission</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (locationLoading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
        <ActivityIndicator size="large" color="#2196F3" />
        <Text style={styles.loadingText}>Getting your location...</Text>
        <Text style={styles.loadingSubText}>Please wait while we verify your work site location</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
      
      <View style={styles.header}>
        <Text style={styles.logo}>
          <Text style={styles.logoGreen}>RR THULA</Text>
          <Text style={styles.logoBlue}>SI</Text>
        </Text>
        <Text style={styles.tagline}>Attendance Camera</Text>
        <Text style={styles.subtitle}>
          {employeeInfo?.name || 'Employee'} - {employeeInfo?.jobRole || 'Position'}
        </Text>
      </View>

      {/* Location Status */}
      <View style={[styles.locationStatus, distance <= ALLOWED_RADIUS_METERS ? styles.locationAllowed : styles.locationDenied]}>
        <Text style={styles.locationStatusText}>
          {distance <= ALLOWED_RADIUS_METERS ? '✅ Within work site range' : '❌ Too far from work site'}
        </Text>
        <Text style={styles.distanceText}>
          Distance: {Math.round(distance)}m (Max: {ALLOWED_RADIUS_METERS}m)
        </Text>
      </View>

      <View style={styles.contentContainer}>
        {/* Map View */}
        <View style={styles.mapContainer}>
          <WebView
            style={styles.mapWebView}
            source={{ html: createMapHTML() }}
            javaScriptEnabled={true}
            domStorageEnabled={true}
          />
        </View>

        {/* Camera View */}
        <View style={styles.cameraContainer}>
          <CameraView
            ref={cameraRef}
            style={styles.camera}
            facing={facing}
          >
            {/* Camera Controls Overlay */}
            <View style={styles.cameraOverlay}>
              <TouchableOpacity
                style={styles.flipButton}
                onPress={() => setFacing(facing === 'back' ? 'front' : 'back')}
              >
                <Text style={styles.flipButtonText}>🔄</Text>
              </TouchableOpacity>
            </View>

            {/* Loading Overlay */}
            {uploading && (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="large" color="#2196F3" />
                <Text style={styles.loadingText}>Recognizing face...</Text>
                <Text style={styles.loadingSubText}>Please wait</Text>
              </View>
            )}

            {/* Face Frame Guide */}
            <View style={styles.faceFrameGuide}>
              <View style={styles.faceFrame}>
                <View style={styles.frameCorner} />
                <View style={[styles.frameCorner, styles.frameCornerTopRight]} />
                <View style={[styles.frameCorner, styles.frameCornerBottomLeft]} />
                <View style={[styles.frameCorner, styles.frameCornerBottomRight]} />
              </View>
            </View>
          </CameraView>
        </View>
      </View>

      <View style={styles.footer}>
        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={styles.refreshButton}
            onPress={getCurrentLocation}
            disabled={locationLoading}
          >
            <Text style={styles.refreshButtonText}>📍 Refresh Location</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.captureButton, 
              (uploading || distance > ALLOWED_RADIUS_METERS) && styles.captureButtonDisabled
            ]}
            onPress={handleCapture}
            disabled={uploading || distance > ALLOWED_RADIUS_METERS}
          >
            <Text style={styles.captureButtonText}>
              {uploading ? 'Recognizing Face...' : 'Mark Attendance'}
            </Text>
          </TouchableOpacity>
        </View>
        
        <View style={styles.instructionContainer}>
          <Text style={styles.instructionText}>
            {distance > ALLOWED_RADIUS_METERS 
              ? `Move closer to the work site (${Math.round(distance - ALLOWED_RADIUS_METERS)}m closer needed)`
              : 'Position your face in the frame and tap "Mark Attendance"'
            }
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  header: {
    alignItems: 'center',
    paddingTop: 50,
    paddingBottom: 15,
    paddingHorizontal: 24,
    backgroundColor: '#ffffff',
  },
  logo: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  logoGreen: {
    color: '#4CAF50',
  },
  logoBlue: {
    color: '#2196F3',
  },
  tagline: {
    fontSize: 16,
    color: '#2196F3',
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 12,
    color: '#666',
  },
  locationStatus: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  locationAllowed: {
    backgroundColor: '#E8F5E8',
  },
  locationDenied: {
    backgroundColor: '#FFEBEE',
  },
  locationStatusText: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  distanceText: {
    fontSize: 12,
    color: '#666',
  },
  contentContainer: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: 15,
  },
  mapContainer: {
    flex: 1,
    marginRight: 8,
    borderRadius: 12,
    overflow: 'hidden',
  },
  mapWebView: {
    flex: 1,
  },
  cameraContainer: {
    flex: 1,
    marginLeft: 8,
    borderRadius: 12,
    overflow: 'hidden',
  },
  camera: {
    flex: 1,
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  permissionIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#f0f8ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  permissionIconText: {
    fontSize: 40,
  },
  permissionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
    textAlign: 'center',
  },
  permissionText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 32,
  },
  permissionButton: {
    backgroundColor: '#2196F3',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 8,
    minWidth: 200,
    alignItems: 'center',
  },
  permissionButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  cameraOverlay: {
    position: 'absolute',
    top: 15,
    right: 15,
    zIndex: 2,
  },
  flipButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  flipButtonText: {
    fontSize: 16,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  loadingText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
    textAlign: 'center',
  },
  loadingSubText: {
    color: '#ffffff',
    fontSize: 12,
    marginTop: 5,
    opacity: 0.8,
    textAlign: 'center',
  },
  faceFrameGuide: {
    position: 'absolute',
    top: '20%',
    left: '15%',
    right: '15%',
    bottom: '30%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  faceFrame: {
    width: '100%',
    height: '70%',
    position: 'relative',
  },
  frameCorner: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderColor: '#4CAF50',
    borderWidth: 2,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    top: 0,
    left: 0,
  },
  frameCornerTopRight: {
    top: 0,
    right: 0,
    left: 'auto',
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
  },
  frameCornerBottomLeft: {
    bottom: 0,
    left: 0,
    top: 'auto',
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderTopWidth: 0,
    borderRightWidth: 0,
  },
  frameCornerBottomRight: {
    bottom: 0,
    right: 0,
    top: 'auto',
    left: 'auto',
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderTopWidth: 0,
    borderLeftWidth: 0,
  },
  footer: {
    paddingHorizontal: 15,
    paddingBottom: 20,
    backgroundColor: '#ffffff',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  refreshButton: {
    flex: 1,
    backgroundColor: '#FF9800',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  refreshButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  captureButton: {
    flex: 2,
    backgroundColor: '#4CAF50',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    shadowColor: '#4CAF50',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  captureButtonDisabled: {
    backgroundColor: '#ccc',
    shadowOpacity: 0,
    elevation: 0,
  },
  captureButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  instructionContainer: {
    alignItems: 'center',
  },
  instructionText: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
    lineHeight: 16,
  },
});
