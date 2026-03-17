import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Modal,
  Dimensions
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';

const { width, height } = Dimensions.get('window');

export default function AddEmployee({ navigation }) {
  const [selectedType, setSelectedType] = useState('employee');
  const [loading, setLoading] = useState(false);
  const [generatedEmployeeId, setGeneratedEmployeeId] = useState('');
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState(null);

  // Form data
  const [formData, setFormData] = useState({
    name: '',
    phoneNumber: '',
    email: '',
    password: '',
    jobRole: '',
    assignedSiteLocation: '',
    workingSchedule: '',
    adminAccessApproved: false
  });

  useEffect(() => {
    generateUniqueEmployeeId();
  }, [selectedType]);

  const generateUniqueEmployeeId = async () => {
    try {
      const prefix = selectedType === 'admin' ? 'adm' : 'emp';
      
      // Get all existing users to find the highest number
      const usersQuery = query(collection(db, 'users'));
      const snapshot = await getDocs(usersQuery);
      
      let highestNumber = 0;
      
      snapshot.docs.forEach(doc => {
        const userData = doc.data();
        if (userData.employeeId && userData.employeeId.startsWith(prefix)) {
          const numberPart = parseInt(userData.employeeId.substring(3));
          if (!isNaN(numberPart) && numberPart > highestNumber) {
            highestNumber = numberPart;
          }
        }
      });
      
      const nextNumber = (highestNumber + 1).toString().padStart(2, '0');
      const newEmployeeId = `${prefix}${nextNumber}`;
      
      setGeneratedEmployeeId(newEmployeeId);
    } catch (error) {
      console.error('Error generating employee ID:', error);
      // Fallback to basic generation
      const prefix = selectedType === 'admin' ? 'adm' : 'emp';
      const randomNumber = Math.floor(Math.random() * 99) + 1;
      const fallbackId = `${prefix}${randomNumber.toString().padStart(2, '0')}`;
      setGeneratedEmployeeId(fallbackId);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      phoneNumber: '',
      email: '',
      password: '',
      jobRole: '',
      assignedSiteLocation: '',
      workingSchedule: '',
      adminAccessApproved: false
    });
    setSelectedLocation(null);
    generateUniqueEmployeeId();
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Handle location picker
  const webViewRef = React.useRef(null);

  const fetchLiveLocation = async () => {
    try {
      // Check if location services are enabled
      const isEnabled = await Location.hasServicesEnabledAsync();
      if (!isEnabled) {
        Alert.alert(
          'Location Services Disabled',
          'Please enable location services (GPS) in your device settings to use this feature.'
        );
        return;
      }

      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Permission to access location was denied');
        return;
      }

      // Try with a slightly lower accuracy first as it's often more reliable and faster
      // and also check last known position
      let location = await Location.getLastKnownPositionAsync({});
      
      if (!location) {
        // If no last known position, get current position with balanced accuracy
        location = await Location.getCurrentPositionAsync({ 
          accuracy: Location.Accuracy.Balanced,
        });
      }

      if (webViewRef.current && location) {
        webViewRef.current.postMessage(JSON.stringify({
          type: 'currentLocationUpdate',
          latitude: location.coords.latitude,
          longitude: location.coords.longitude
        }));
      } else {
        throw new Error('Could not determine location');
      }
    } catch (error) {
      console.error('Error getting location:', error);
      
      // If Balanced failed, try one last time with even lower accuracy or just show error
      try {
        const fallbackLocation = await Location.getCurrentPositionAsync({ 
          accuracy: Location.Accuracy.Lowest,
        });
        
        if (webViewRef.current && fallbackLocation) {
          webViewRef.current.postMessage(JSON.stringify({
            type: 'currentLocationUpdate',
            latitude: fallbackLocation.coords.latitude,
            longitude: fallbackLocation.coords.longitude
          }));
          return;
        }
      } catch (e) {
        // Fallback also failed
      }

      Alert.alert(
        'Location Error',
        'Unable to get your current location. Please ensure you are in an area with good GPS reception and that your location services are active.'
      );
    }
  };

  const handleLocationMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'locationSelected') {
        const locationString = `${data.latitude.toFixed(6)}, ${data.longitude.toFixed(6)}`;
        setSelectedLocation({
          latitude: data.latitude,
          longitude: data.longitude,
          locationString: locationString
        });
        setFormData(prev => ({
          ...prev,
          assignedSiteLocation: locationString
        }));
      } else if (data.type === 'requestCurrentLocation') {
        fetchLiveLocation();
      }
    } catch (error) {
      console.log("Error parsing location message:", error);
    }
  };

  const confirmLocation = () => {
    if (!selectedLocation) {
      Alert.alert('Error', 'Please select a location on the map');
      return;
    }
    setShowLocationPicker(false);
    Alert.alert(
      'Location Set',
      `Site location has been set to:\nLat: ${selectedLocation.latitude.toFixed(6)}\nLng: ${selectedLocation.longitude.toFixed(6)}`
    );
  };

  const openLocationPicker = () => {
    setShowLocationPicker(true);
  };

  const validateForm = () => {
    const { name, phoneNumber, email, password, jobRole, assignedSiteLocation, workingSchedule } = formData;
    
    if (!name.trim()) {
      Alert.alert('Error', 'Please enter employee name');
      return false;
    }
    if (!phoneNumber.trim()) {
      Alert.alert('Error', 'Please enter phone number');
      return false;
    }
    if (!email.trim()) {
      Alert.alert('Error', 'Please enter email address');
      return false;
    }
    if (!password || password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters long');
      return false;
    }
    if (!jobRole.trim()) {
      Alert.alert('Error', 'Please enter job role');
      return false;
    }
    if (!assignedSiteLocation.trim()) {
      Alert.alert('Error', 'Please select assigned site location from map');
      return false;
    }
    if (!workingSchedule.trim()) {
      Alert.alert('Error', 'Please enter working schedule');
      return false;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      Alert.alert('Error', 'Please enter a valid email address');
      return false;
    }

    return true;
  };

  const handleNextToFaceRegistration = () => {
    if (!validateForm()) return;

    // Navigate to face registration with form data and employee ID
    navigation.navigate('FaceRegister', {
      employeeData: {
        ...formData,
        employeeId: generatedEmployeeId,
        type: selectedType,
        locationCoordinates: selectedLocation
      }
    });
  };

  // Generate map HTML
  const createMapHTML = () => {
    const defaultLat = 11.6643;
    const defaultLng = 78.1460;
    
    return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <title>Select Work Site</title>
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <style>
            body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
            #map { height: 100vh; width: 100vw; }
            .info-box {
                position: absolute; top: 70px; left: 10px; right: 10px;
                background: white; padding: 10px; border-radius: 8px;
                box-shadow: 0 2px 10px rgba(0,0,0,0.2); z-index: 1000;
                font-size: 12px; text-align: center;
                pointer-events: none;
            }
            .search-container {
                position: absolute; top: 10px; left: 10px; right: 10px;
                display: flex; gap: 8px; z-index: 1001;
            }
            .search-input {
                flex: 1; padding: 12px 16px; border-radius: 12px;
                border: none; box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                font-size: 14px; outline: none;
            }
            .search-button {
                background: #2196F3; color: white; border: none;
                padding: 0 16px; border-radius: 12px; font-weight: bold;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            }
            .location-button {
                position: absolute; bottom: 20px; right: 20px;
                width: 50px; height: 50px; background: white;
                border-radius: 25px; display: flex; align-items: center;
                justify-content: center; box-shadow: 0 4px 12px rgba(0,0,0,0.2);
                z-index: 1000; border: none;
            }
        </style>
    </head>
    <body>
        <div class="search-container">
            <input type="text" id="searchInput" class="search-input" placeholder="Search for a location...">
            <button class="search-button" onclick="searchLocation()">Search</button>
        </div>
        <div class="info-box">
            <strong>📍 Tap on the map to set the work site location</strong>
        </div>
        <div id="map"></div>
        <button class="location-button" onclick="getCurrentLocation()">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="#2196F3"><path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3c-.46-4.17-3.77-7.48-7.94-7.94V1h-2v2.06C6.83 3.52 3.52 6.83 3.06 11H1v2h2.06c.46 4.17 3.77 7.48 7.94 7.94V23h2v-2.06c4.17-.46 7.48-3.77 7.94-7.94H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"/></svg>
        </button>
        
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <script>
            const map = L.map('map', { zoomControl: false }).setView([${defaultLat}, ${defaultLng}], 13);
            L.control.zoom({ position: 'bottomleft' }).addTo(map);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19,
                attribution: '© OpenStreetMap'
            }).addTo(map);
            
            let workSiteMarker = null;
            let currentLocationMarker = null;
            
            function updateMarker(lat, lng, isSelection = true) {
                if (workSiteMarker) map.removeLayer(workSiteMarker);
                
                workSiteMarker = L.marker([lat, lng], {
                    icon: L.icon({
                        iconUrl: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#F44336" width="30" height="30"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>'),
                        iconSize: [30, 30],
                        iconAnchor: [15, 30]
                    })
                }).addTo(map);
                
                if (isSelection) {
                    window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: 'locationSelected',
                        latitude: lat,
                        longitude: lng
                    }));
                }
            }

            map.on('click', function(e) {
                updateMarker(e.latlng.lat, e.latlng.lng);
            });

            async function searchLocation() {
                const query = document.getElementById('searchInput').value;
                if (!query) return;

                try {
                    const response = await fetch(\`https://nominatim.openstreetmap.org/search?format=json&q=\${encodeURIComponent(query)}\`);
                    const data = await response.json();
                    
                    if (data && data.length > 0) {
                        const { lat, lon } = data[0];
                        const latitude = parseFloat(lat);
                        const longitude = parseFloat(lon);
                        
                        map.setView([latitude, longitude], 15);
                        updateMarker(latitude, longitude);
                    } else {
                        alert('Location not found');
                    }
                } catch (error) {
                    console.error('Search error:', error);
                }
            }

            function getCurrentLocation() {
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'requestCurrentLocation' }));
            }

            window.addEventListener('message', (event) => {
                const data = JSON.parse(event.data);
                if (data.type === 'currentLocationUpdate') {
                    const { latitude, longitude } = data;
                    map.setView([latitude, longitude], 15);
                    
                    if (currentLocationMarker) map.removeLayer(currentLocationMarker);
                    
                    currentLocationMarker = L.marker([latitude, longitude], {
                        icon: L.icon({
                            iconUrl: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#2196F3" width="20" height="20"><circle cx="12" cy="12" r="8" fill="#2196F3" fill-opacity="0.3"/><circle cx="12" cy="12" r="4" fill="#2196F3"/></svg>'),
                            iconSize: [20, 20],
                            iconAnchor: [10, 10]
                        })
                    }).addTo(map);

                    // Also select it by default
                    updateMarker(latitude, longitude);
                }
            });
        </script>
    </body>
    </html>
    `;
  };

  const renderInputField = (label, field, keyboardType = 'default', secureTextEntry = false) => (
    <View style={styles.inputGroup}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={formData[field]}
        onChangeText={(value) => handleInputChange(field, value)}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        autoCapitalize={field === 'email' ? 'none' : 'words'}
        autoCorrect={false}
      />
    </View>
  );

  const renderLocationField = () => (
    <View style={styles.inputGroup}>
      <Text style={styles.label}>Assigned Site Location</Text>
      <TouchableOpacity
        style={[styles.locationButton, selectedLocation ? styles.locationButtonSelected : null]}
        onPress={openLocationPicker}
      >
        <Ionicons 
          name="location" 
          size={20} 
          color={selectedLocation ? "#2196F3" : "#666"} 
        />
        <Text style={[
          styles.locationButtonText,
          selectedLocation ? styles.locationButtonTextSelected : null
        ]}>
          {selectedLocation 
            ? `${selectedLocation.latitude.toFixed(6)}, ${selectedLocation.longitude.toFixed(6)}`
            : 'Tap to select location from map'
          }
        </Text>
        <Ionicons name="chevron-forward" size={16} color="#ccc" />
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#2196F3" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.menuButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Add Employee</Text>
          <Text style={styles.headerSubtitle}>Step 1: Basic Information</Text>
        </View>
      </View>

      <KeyboardAvoidingView 
        style={styles.flex} 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Employee ID Display */}
          <View style={styles.employeeIdContainer}>
            <Text style={styles.employeeIdLabel}>Generated Employee ID</Text>
            <View style={styles.employeeIdCard}>
              <Ionicons name="person-circle" size={24} color="#2196F3" />
              <Text style={styles.employeeIdText}>{generatedEmployeeId}</Text>
              <TouchableOpacity onPress={generateUniqueEmployeeId} style={styles.refreshButton}>
                <Ionicons name="refresh" size={20} color="#2196F3" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Type Selection Buttons */}
          <View style={styles.typeSelectionContainer}>
            <TouchableOpacity
              style={[
                styles.typeButton,
                selectedType === 'employee' && styles.activeTypeButton
              ]}
              onPress={() => setSelectedType('employee')}
            >
              <Ionicons 
                name="person" 
                size={20} 
                color={selectedType === 'employee' ? '#ffffff' : '#2196F3'} 
              />
              <Text style={[
                styles.typeButtonText,
                selectedType === 'employee' && styles.activeTypeButtonText
              ]}>
                Employee
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.typeButton,
                selectedType === 'admin' && styles.activeTypeButton
              ]}
              onPress={() => setSelectedType('admin')}
            >
              <Ionicons 
                name="shield-checkmark" 
                size={20} 
                color={selectedType === 'admin' ? '#ffffff' : '#2196F3'} 
              />
              <Text style={[
                styles.typeButtonText,
                selectedType === 'admin' && styles.activeTypeButtonText
              ]}>
                Admin
              </Text>
            </TouchableOpacity>
          </View>

          {/* Form Fields */}
          <View style={styles.formContainer}>
            <Text style={styles.formTitle}>
              {selectedType === 'admin' ? 'Admin' : 'Employee'} Information
            </Text>

            {renderInputField('Full Name', 'name')}
            {renderInputField('Phone Number', 'phoneNumber', 'phone-pad')}
            {renderInputField('Email Address', 'email', 'email-address')}
            {renderInputField('Password', 'password', 'default', true)}
            {renderInputField('Job Role', 'jobRole')}
            
            {/* Location Field */}
            {renderLocationField()}
            
            {renderInputField('Working Schedule', 'workingSchedule')}

            {/* Admin Access Approval Checkbox (only for admin type) */}
            {selectedType === 'admin' && (
              <View style={styles.checkboxContainer}>
                <TouchableOpacity
                  style={styles.checkbox}
                  onPress={() => handleInputChange('adminAccessApproved', !formData.adminAccessApproved)}
                >
                  {formData.adminAccessApproved && (
                    <Ionicons name="checkmark" size={16} color="#2196F3" />
                  )}
                </TouchableOpacity>
                <Text style={styles.checkboxLabel}>Admin access is approved</Text>
              </View>
            )}

            {/* Next Button */}
            <TouchableOpacity
              style={[styles.nextButton, loading && styles.disabledButton]}
              onPress={handleNextToFaceRegistration}
              disabled={loading}
            >
              <Ionicons name="camera" size={20} color="#ffffff" />
              <Text style={styles.nextButtonText}>Next: Register Face</Text>
              <Ionicons name="arrow-forward" size={20} color="#ffffff" />
            </TouchableOpacity>

            {/* Reset Button */}
            <TouchableOpacity
              style={styles.resetButton}
              onPress={resetForm}
            >
              <Ionicons name="refresh" size={18} color="#2196F3" />
              <Text style={styles.resetButtonText}>Reset Form</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Location Picker Modal */}
      <Modal
        visible={showLocationPicker}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowLocationPicker(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity 
              style={styles.modalCloseButton}
              onPress={() => setShowLocationPicker(false)}
            >
              <Ionicons name="close" size={24} color="#333" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Select Site Location</Text>
            <TouchableOpacity 
              style={styles.modalConfirmButton}
              onPress={confirmLocation}
              disabled={!selectedLocation}
            >
              <Text style={[
                styles.modalConfirmText,
                !selectedLocation && styles.disabledText
              ]}>
                Confirm
              </Text>
            </TouchableOpacity>
          </View>

          <WebView
            ref={webViewRef}
            style={styles.mapWebView}
            source={{ html: createMapHTML() }}
            onMessage={handleLocationMessage}
            javaScriptEnabled={true}
            domStorageEnabled={true}
          />

          {selectedLocation && (
            <View style={styles.selectedLocationInfo}>
              <Ionicons name="location" size={16} color="#2196F3" />
              <Text style={styles.selectedLocationText}>
                Selected: {selectedLocation.latitude.toFixed(6)}, {selectedLocation.longitude.toFixed(6)}
              </Text>
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  flex: {
    flex: 1,
  },
  header: {
    backgroundColor: '#2196F3',
    paddingVertical: 20,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#2196F3',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    marginBottom: 16,
    zIndex: 10,
  },
  menuButton: {
    padding: 8,
    marginRight: 15,
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 15,
    color: '#E0F2FE',
    marginTop: 4,
    fontWeight: '500',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 8,
  },
  employeeIdContainer: {
    marginBottom: 24,
  },
  employeeIdLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
    letterSpacing: -0.5,
  },
  employeeIdCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  employeeIdText: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    color: '#2196F3',
    marginLeft: 16,
    letterSpacing: 1,
  },
  refreshButton: {
    padding: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
  },
  typeSelectionContainer: {
    flexDirection: 'row',
    marginBottom: 28,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  typeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: 'transparent',
  },
  activeTypeButton: {
    backgroundColor: '#2196F3',
    shadowColor: '#2196F3',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  typeButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#64748B',
    marginLeft: 8,
  },
  activeTypeButtonText: {
    color: '#FFFFFF',
  },
  formContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
    marginBottom: 40,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  formTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 24,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    backgroundColor: '#F8FAFC',
    color: '#0F172A',
  },
  locationButton: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
  },
  locationButtonSelected: {
    borderColor: '#2196F3',
    backgroundColor: '#EFF6FF',
  },
  locationButtonText: {
    flex: 1,
    fontSize: 15,
    color: '#64748B',
    marginLeft: 12,
  },
  locationButtonTextSelected: {
    color: '#2196F3',
    fontWeight: '600',
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 24,
    padding: 16,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
    backgroundColor: '#FFFFFF',
  },
  checkboxLabel: {
    fontSize: 15,
    color: '#0F172A',
    flex: 1,
    fontWeight: '500',
  },
  nextButton: {
    backgroundColor: '#2196F3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    borderRadius: 16,
    marginTop: 12,
    marginBottom: 16,
    shadowColor: '#2196F3',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
    gap: 12,
  },
  disabledButton: {
    backgroundColor: '#CBD5E1',
    shadowOpacity: 0,
    elevation: 0,
  },
  nextButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  resetButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 16,
    gap: 8,
  },
  resetButtonText: {
    color: '#64748B',
    fontSize: 15,
    fontWeight: '700',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  modalHeader: {
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    zIndex: 10,
  },
  modalCloseButton: {
    padding: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  modalConfirmButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
  },
  modalConfirmText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2196F3',
  },
  disabledText: {
    color: '#94A3B8',
  },
  mapWebView: {
    flex: 1,
  },
  selectedLocationInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 4,
  },
  selectedLocationText: {
    fontSize: 15,
    color: '#0F172A',
    marginLeft: 12,
    fontWeight: '600',
  },
});