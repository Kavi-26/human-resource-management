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
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Select Work Site</title>
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <style>
            body { margin: 0; padding: 0; }
            #map { height: 100vh; width: 100vw; }
            .info-box {
                position: absolute; top: 10px; left: 10px; right: 10px;
                background: white; padding: 15px; border-radius: 8px;
                box-shadow: 0 2px 10px rgba(0,0,0,0.2); z-index: 1000;
                font-family: Arial, sans-serif; font-size: 14px;
                text-align: center;
            }
        </style>
    </head>
    <body>
        <div class="info-box">
            <strong>📍 Tap on the map to set the work site location</strong>
            <br><small>This will be the assigned site location for the employee</small>
        </div>
        <div id="map"></div>
        
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <script>
            const map = L.map('map').setView([${defaultLat}, ${defaultLng}], 13);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 19,
                attribution: '© OpenStreetMap contributors'
            }).addTo(map);
            
            let workSiteMarker = null;
            
            map.on('click', function(e) {
                const lat = e.latlng.lat;
                const lng = e.latlng.lng;
                
                if (workSiteMarker) {
                    map.removeLayer(workSiteMarker);
                }
                
                workSiteMarker = L.marker([lat, lng], {
                    icon: L.icon({
                        iconUrl: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#2196F3" width="30" height="30"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>'),
                        iconSize: [30, 30],
                        iconAnchor: [15, 30]
                    })
                }).addTo(map);
                
                workSiteMarker.bindPopup('🏢 Work Site Location<br>Lat: ' + lat.toFixed(6) + '<br>Lng: ' + lng.toFixed(6)).openPopup();
                
                window.ReactNativeWebView.postMessage(JSON.stringify({
                    type: 'locationSelected',
                    latitude: lat,
                    longitude: lng
                }));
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
    backgroundColor: '#f5f5f5',
  },
  flex: {
    flex: 1,
  },
  header: {
    backgroundColor: '#2196F3',
    paddingVertical: 15,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
  },
  menuButton: {
    padding: 8,
    marginRight: 15,
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#ffffff',
    opacity: 0.8,
  },
  content: {
    flex: 1,
    padding: 20,
  },
  employeeIdContainer: {
    marginBottom: 20,
  },
  employeeIdLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  employeeIdCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  employeeIdText: {
    flex: 1,
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2196F3',
    marginLeft: 12,
  },
  refreshButton: {
    padding: 8,
  },
  typeSelectionContainer: {
    flexDirection: 'row',
    marginBottom: 25,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 6,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  typeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  activeTypeButton: {
    backgroundColor: '#2196F3',
  },
  typeButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2196F3',
    marginLeft: 8,
  },
  activeTypeButtonText: {
    color: '#ffffff',
  },
  formContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 15,
    padding: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 20,
    textAlign: 'center',
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#fafafa',
    color: '#333',
  },
  locationButton: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fafafa',
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  locationButtonSelected: {
    borderColor: '#2196F3',
    backgroundColor: '#f0f8ff',
  },
  locationButtonText: {
    flex: 1,
    fontSize: 16,
    color: '#666',
    marginLeft: 12,
  },
  locationButtonTextSelected: {
    color: '#2196F3',
    fontWeight: '500',
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderColor: '#2196F3',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    backgroundColor: '#ffffff',
  },
  checkboxLabel: {
    fontSize: 16,
    color: '#333',
    flex: 1,
  },
  nextButton: {
    backgroundColor: '#2196F3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 10,
    marginTop: 10,
    marginBottom: 10,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    gap: 8,
  },
  disabledButton: {
    backgroundColor: '#ccc',
  },
  nextButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  resetButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#2196F3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    gap: 8,
  },
  resetButtonText: {
    color: '#2196F3',
    fontSize: 14,
    fontWeight: '600',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    backgroundColor: '#ffffff',
  },
  modalCloseButton: {
    padding: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
    textAlign: 'center',
  },
  modalConfirmButton: {
    padding: 8,
  },
  modalConfirmText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2196F3',
  },
  disabledText: {
    color: '#ccc',
  },
  mapWebView: {
    flex: 1,
  },
  selectedLocationInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 15,
    backgroundColor: '#f0f8ff',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  selectedLocationText: {
    fontSize: 14,
    color: '#2196F3',
    marginLeft: 8,
    fontWeight: '500',
  },
});