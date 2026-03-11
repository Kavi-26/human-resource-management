import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  Alert,
  ScrollView,
  ActivityIndicator,
  Modal,
  Animated,
  Dimensions,
  PanResponder
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { collection, getDocs, query, where, orderBy, addDoc, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthProvider';

const { height: screenHeight } = Dimensions.get('window');

export default function AdminDashboard({ navigation }) {
  const { user } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [adminProfile, setAdminProfile] = useState(null);
  const [stats, setStats] = useState({
    totalEmployees: 0,
    presentToday: 0,
    absentToday: 0
  });
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  
  // Bottom slider states
  const [showSlider, setShowSlider] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [markingAttendance, setMarkingAttendance] = useState(false);
  const [slideAnim] = useState(new Animated.Value(0));

  useEffect(() => {
    if (user) {
      fetchAdminProfile();
    }
  }, [user]);

  useEffect(() => {
    if (adminProfile?.assignedSiteLocation) {
      fetchEmployees();
    }
  }, [adminProfile]);

  const fetchAdminProfile = async () => {
    try {
      const usersQuery = query(
        collection(db, 'users'),
        where('uid', '==', user.uid)
      );
      
      const querySnapshot = await getDocs(usersQuery);
      
      if (!querySnapshot.empty) {
        const userData = querySnapshot.docs[0].data();
        setAdminProfile(userData);
      } else {
        Alert.alert('Error', 'Admin profile not found');
      }
    } catch (error) {
      console.error('Error fetching admin profile:', error);
      Alert.alert('Error', 'Failed to load admin profile');
    }
  };

  const fetchEmployees = async () => {
    if (!adminProfile?.assignedSiteLocation) {
      console.log('No assigned site location found for admin');
      return;
    }

    setLoading(true);
    try {
      // Try the simple query first (without orderBy to avoid index requirement)
      const employeesQuery = query(
        collection(db, 'users'),
        where('type', '==', 'employee'),
        where('action', '==', true),
        where('assignedSiteLocation', '==', adminProfile.assignedSiteLocation)
      );
      
      const snapshot = await getDocs(employeesQuery);
      const employeesData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      // Sort client-side instead of using orderBy in query
      const sortedEmployees = employeesData.sort((a, b) => {
        if (a.createdAt && b.createdAt) {
          return b.createdAt.toMillis() - a.createdAt.toMillis();
        }
        return 0;
      });
      
      setEmployees(sortedEmployees);
      calculateStats(sortedEmployees);
      
    } catch (error) {
      console.error('Error fetching employees:', error);
      
      // Fallback: fetch all employees and filter client-side
      try {
        console.log('Using fallback query...');
        const allEmployeesQuery = query(
          collection(db, 'users'),
          where('type', '==', 'employee')
        );
        
        const snapshot = await getDocs(allEmployeesQuery);
        const allEmployees = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        
        // Filter by both action and assignedSiteLocation client-side
        const filteredEmployees = allEmployees.filter(
          employee => employee.action === true && 
                     employee.assignedSiteLocation === adminProfile.assignedSiteLocation
        );
        
        // Sort client-side
        const sortedEmployees = filteredEmployees.sort((a, b) => {
          if (a.createdAt && b.createdAt) {
            return b.createdAt.toMillis() - a.createdAt.toMillis();
          }
          return 0;
        });
        
        setEmployees(sortedEmployees);
        calculateStats(sortedEmployees);
        
      } catch (fallbackError) {
        console.error('Fallback query also failed:', fallbackError);
        Alert.alert('Error', 'Failed to fetch employees data');
      }
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (employeesData) => {
    // This is a simplified calculation
    // In a real app, you'd check actual attendance records for today
    const total = employeesData.length;
    const present = Math.floor(total * 0.8); // 80% present (mock data)
    const absent = total - present; // remaining absent

    setStats({
      totalEmployees: total,
      presentToday: present,
      absentToday: absent
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    if (adminProfile?.assignedSiteLocation) {
      await fetchEmployees();
    } else {
      await fetchAdminProfile();
    }
    setRefreshing(false);
  };

  // Bottom slider functions
  const openSlider = (employee) => {
    setSelectedEmployee(employee);
    setShowSlider(true);
    Animated.spring(slideAnim, {
      toValue: 1,
      useNativeDriver: true,
    }).start();
  };

  const closeSlider = () => {
    Animated.spring(slideAnim, {
      toValue: 0,
      useNativeDriver: true,
    }).start(() => {
      setShowSlider(false);
      setSelectedEmployee(null);
    });
  };

  const getCurrentDateString = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const markAttendance = async (status) => {
    if (!selectedEmployee || !adminProfile?.assignedSiteLocation) {
      Alert.alert('Error', 'Missing employee or site location information');
      return;
    }

    setMarkingAttendance(true);
    try {
      const currentDate = getCurrentDateString();
      const timestamp = Timestamp.now();
      
      // Create attendance record in the main attendance collection
      const attendanceData = {
        employeeId: selectedEmployee.employeeId,
        employeeName: selectedEmployee.name,
        userId: selectedEmployee.id,
        status: status,
        timestamp: timestamp,
        date: currentDate,
        assignedSiteLocation: selectedEmployee.assignedSiteLocation,
        jobRole: selectedEmployee.jobRole,
        markedBy: user.uid,
        markedByName: adminProfile.name,
        adminMarked: true,
        createdAt: timestamp
      };

      // Add to main attendance collection
      await addDoc(collection(db, 'attendance'), attendanceData);

      // Create date-wise collection under assignedSiteLocation
      const siteLocationPath = `siteLocations/${selectedEmployee.assignedSiteLocation}/dates/${currentDate}/attendance`;
      await addDoc(collection(db, siteLocationPath), attendanceData);

      // Show success message
      Alert.alert(
        'Success', 
        `${status} marked successfully for ${selectedEmployee.name}`,
        [
          {
            text: 'OK',
            onPress: () => {
              closeSlider();
              // Optionally refresh the employee list or stats
              fetchEmployees();
            }
          }
        ]
      );

    } catch (error) {
      console.error('Error marking attendance:', error);
      Alert.alert('Error', 'Failed to mark attendance. Please try again.');
    } finally {
      setMarkingAttendance(false);
    }
  };

  const navigateToAttendanceScreen = () => {
    closeSlider();
    // Navigate to attendance screen with employee data
    navigation.navigate('AttendanceScreen', {
      employeeData: selectedEmployee,
      adminProfile: adminProfile
    });
  };

  const renderStatCard = (title, value, icon, color) => (
    <View style={[styles.statCard, { borderLeftColor: color }]}>
      <View style={styles.statContent}>
        <View style={styles.statTextContainer}>
          <Text style={styles.statTitle}>{title}</Text>
          <Text style={[styles.statValue, { color }]}>{value}</Text>
        </View>
        <View style={[styles.statIcon, { backgroundColor: color + '20' }]}>
          <Ionicons name={icon} size={24} color={color} />
        </View>
      </View>
    </View>
  );

  const renderEmployeeItem = ({ item }) => {
    // Generate a random status for demo purposes (only Present or Absent)
    // In a real app, you'd fetch actual attendance data
    const statuses = ['Present', 'Absent'];
    const statusColors = {
      'Present': '#4CAF50',
      'Absent': '#F44336'
    };
    const randomStatus = statuses[Math.floor(Math.random() * statuses.length)];
    
    return (
      <TouchableOpacity 
        style={styles.employeeCard}
        onPress={() => openSlider(item)}
        activeOpacity={0.7}
      >
        <View style={styles.employeeAvatar}>
          <Text style={styles.employeeInitials}>
            {item.name ? item.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : 'EMP'}
          </Text>
        </View>
        
        <View style={styles.employeeInfo}>
          <Text style={styles.employeeName}>{item.name || 'Employee Name'}</Text>
          <Text style={styles.employeeRole}>{item.jobRole || 'Job Role'}</Text>
          <Text style={styles.employeeLocation}>{item.assignedSiteLocation || 'Site Location'}</Text>
          <Text style={styles.employeePhone}>{item.phoneNumber || 'Phone Number'}</Text>
        </View>
        
        <View style={styles.employeeStatus}>
          <View style={[styles.statusBadge, { backgroundColor: statusColors[randomStatus] }]}>
            <Text style={styles.statusText}>{randomStatus}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color="#ccc" style={styles.chevronIcon} />
        </View>
      </TouchableOpacity>
    );
  };

  const renderBottomSlider = () => {
    if (!showSlider || !selectedEmployee) return null;

    const translateY = slideAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [screenHeight, 0],
    });

    return (
      <Modal
        transparent
        visible={showSlider}
        onRequestClose={closeSlider}
        animationType="none"
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity 
            style={styles.backdropTouchable}
            activeOpacity={1}
            onPress={closeSlider}
          />
          
          <Animated.View 
            style={[
              styles.bottomSlider,
              { transform: [{ translateY }] }
            ]}
          >
            {/* Drag Handle */}
            <View style={styles.dragHandle} />
            
            {/* Employee Info Header */}
            <View style={styles.sliderHeader}>
              <View style={styles.employeeSliderAvatar}>
                <Text style={styles.employeeSliderInitials}>
                  {selectedEmployee.name ? selectedEmployee.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : 'EMP'}
                </Text>
              </View>
              <View style={styles.sliderEmployeeInfo}>
                <Text style={styles.sliderEmployeeName}>{selectedEmployee.name}</Text>
                <Text style={styles.sliderEmployeeRole}>{selectedEmployee.jobRole}</Text>
                <Text style={styles.sliderEmployeeId}>ID: {selectedEmployee.employeeId}</Text>
              </View>
            </View>

            {/* Attendance Actions */}
            <View style={styles.actionsContainer}>
              <Text style={styles.actionsTitle}>Mark Attendance</Text>
              
              {/* Camera-based Attendance */}
              <TouchableOpacity
                style={[styles.actionButton, styles.cameraButton]}
                onPress={navigateToAttendanceScreen}
                disabled={markingAttendance}
              >
                <Ionicons name="camera" size={24} color="#ffffff" />
                <View style={styles.actionButtonTextContainer}>
                  <Text style={styles.actionButtonTitle}>Face Recognition</Text>
                  <Text style={styles.actionButtonSubtitle}>Use camera for attendance</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#ffffff" />
              </TouchableOpacity>

              {/* Manual Present */}
              <TouchableOpacity
                style={[styles.actionButton, styles.presentButton]}
                onPress={() => markAttendance('Present')}
                disabled={markingAttendance}
              >
                <Ionicons name="checkmark-circle" size={24} color="#ffffff" />
                <View style={styles.actionButtonTextContainer}>
                  <Text style={styles.actionButtonTitle}>Mark Present</Text>
                  <Text style={styles.actionButtonSubtitle}>Employee is present</Text>
                </View>
                {markingAttendance && <ActivityIndicator size="small" color="#ffffff" />}
              </TouchableOpacity>

              {/* Manual Absent */}
              <TouchableOpacity
                style={[styles.actionButton, styles.absentButton]}
                onPress={() => markAttendance('Absent')}
                disabled={markingAttendance}
              >
                <Ionicons name="close-circle" size={24} color="#ffffff" />
                <View style={styles.actionButtonTextContainer}>
                  <Text style={styles.actionButtonTitle}>Mark Absent</Text>
                  <Text style={styles.actionButtonSubtitle}>Employee is absent</Text>
                </View>
                {markingAttendance && <ActivityIndicator size="small" color="#ffffff" />}
              </TouchableOpacity>
            </View>

            {/* Cancel Button */}
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={closeSlider}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </Modal>
    );
  };

  if (!adminProfile) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#2196F3" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2196F3" />
          <Text style={styles.loadingText}>Loading admin profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#2196F3" />
      
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Admin Dashboard</Text>
          <Text style={styles.headerSubtitle}>
            {adminProfile.assignedSiteLocation || 'Site Location'}
          </Text>
        </View>
        
        <TouchableOpacity style={styles.notificationButton}>
          <Ionicons name="notifications-outline" size={24} color="#ffffff" />
        </TouchableOpacity>
      </View>

      <ScrollView 
        style={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Welcome Card */}
        <View style={styles.welcomeCard}>
          <Text style={styles.welcomeTitle}>
            Welcome back, {adminProfile.name || 'Admin'}!
          </Text>
          <Text style={styles.welcomeText}>
            Managing employees at {adminProfile.assignedSiteLocation || 'your site'}
          </Text>
          <Text style={styles.welcomeSubtext}>
            Here's what's happening with your team today
          </Text>
        </View>

        {/* Stats Grid - Only Total, Present, and Absent */}
        <View style={styles.statsContainer}>
          <Text style={styles.sectionTitle}>Today's Overview</Text>
          <View style={styles.statsGrid}>
            {renderStatCard('Total Employees', stats.totalEmployees, 'people', '#2196F3')}
            {renderStatCard('Present Today', stats.presentToday, 'checkmark-circle', '#4CAF50')}
            {renderStatCard('Absent Today', stats.absentToday, 'close-circle', '#F44336')}
          </View>
        </View>

        {/* Site Location Info */}
        {adminProfile.assignedSiteLocation && (
          <View style={styles.siteLocationCard}>
            <View style={styles.siteLocationHeader}>
              <Ionicons name="location" size={20} color="#2196F3" />
              <Text style={styles.siteLocationTitle}>Your Site Location</Text>
            </View>
            <Text style={styles.siteLocationText}>{adminProfile.assignedSiteLocation}</Text>
            <Text style={styles.siteLocationSubtext}>
              You manage {stats.totalEmployees} employees at this location
            </Text>
          </View>
        )}

        {/* Employees at Site Location */}
        <View style={styles.employeesContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              Employees at {adminProfile.assignedSiteLocation || 'Site'}
            </Text>
            <TouchableOpacity>
              <Text style={styles.viewAllText}>View All ({employees.length})</Text>
            </TouchableOpacity>
          </View>
          
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#2196F3" />
              <Text style={styles.loadingText}>Loading employees...</Text>
            </View>
          ) : (
            <FlatList
              data={employees.slice(0, 5)}
              keyExtractor={(item) => item.id}
              renderItem={renderEmployeeItem}
              scrollEnabled={false}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              ListEmptyComponent={() => (
                <View style={styles.emptyContainer}>
                  <Ionicons name="people-outline" size={48} color="#ccc" />
                  <Text style={styles.emptyText}>
                    No employees found at {adminProfile.assignedSiteLocation || 'this site'}
                  </Text>
                  <Text style={styles.emptySubtext}>
                    Employees need to be assigned to your site location
                  </Text>
                </View>
              )}
            />
          )}
        </View>
      </ScrollView>

      {/* Bottom Slider */}
      {renderBottomSlider()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#64748B',
    textAlign: 'center',
    fontWeight: '500',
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
  notificationButton: {
    padding: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 12,
  },
  content: {
    flex: 1,
  },
  welcomeCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 24,
    marginBottom: 24,
    padding: 24,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  welcomeTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  welcomeText: {
    fontSize: 16,
    color: '#2196F3',
    fontWeight: '600',
    marginBottom: 8,
  },
  welcomeSubtext: {
    fontSize: 14,
    color: '#64748B',
    lineHeight: 22,
  },
  statsContainer: {
    marginHorizontal: 24,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 16,
    letterSpacing: -0.5,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 16,
  },
  statCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    width: '47%',
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    marginBottom: 6,
  },
  statContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statTextContainer: {
    flex: 1,
  },
  statTitle: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 6,
    fontWeight: '600',
  },
  statValue: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  statIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  siteLocationCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 24,
    marginBottom: 28,
    padding: 20,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  siteLocationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  siteLocationTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginLeft: 8,
  },
  siteLocationText: {
    fontSize: 20,
    fontWeight: '800',
    color: '#2196F3',
    marginBottom: 6,
    letterSpacing: -0.5,
  },
  siteLocationSubtext: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  employeesContainer: {
    marginHorizontal: 24,
    marginBottom: 40,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  viewAllText: {
    fontSize: 14,
    color: '#2196F3',
    fontWeight: '700',
  },
  employeeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  employeeAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    borderWidth: 1,
    borderColor: '#E0E7FF',
  },
  employeeInitials: {
    fontSize: 18,
    fontWeight: '800',
    color: '#4F46E5',
    letterSpacing: 1,
  },
  employeeInfo: {
    flex: 1,
  },
  employeeName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  employeeRole: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 4,
    fontWeight: '500',
  },
  employeeLocation: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 2,
  },
  employeePhone: {
    fontSize: 13,
    color: '#64748B',
  },
  employeeStatus: {
    alignItems: 'flex-end',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    marginBottom: 8,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  chevronIcon: {
    marginTop: 4,
  },
  separator: {
    height: 12,
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#475569',
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 20,
  },
  
  // Bottom Slider Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  backdropTouchable: {
    ...StyleSheet.absoluteFillObject,
  },
  bottomSlider: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 12,
    paddingHorizontal: 24,
    paddingBottom: 40,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 10,
  },
  dragHandle: {
    width: 48,
    height: 5,
    backgroundColor: '#CBD5E1',
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 24,
  },
  sliderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 32,
    backgroundColor: '#F8FAFC',
    padding: 16,
    borderRadius: 16,
  },
  employeeSliderAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  employeeSliderInitials: {
    fontSize: 22,
    fontWeight: '800',
    color: '#4F46E5',
    letterSpacing: 1,
  },
  sliderEmployeeInfo: {
    flex: 1,
  },
  sliderEmployeeName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
    letterSpacing: -0.5,
  },
  sliderEmployeeRole: {
    fontSize: 15,
    color: '#475569',
    fontWeight: '500',
    marginBottom: 4,
  },
  sliderEmployeeId: {
    fontSize: 13,
    color: '#2196F3',
    fontWeight: '700',
  },
  actionsContainer: {
    marginBottom: 24,
  },
  actionsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 16,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    borderRadius: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  cameraButton: {
    backgroundColor: '#2196F3',
  },
  presentButton: {
    backgroundColor: '#4CAF50',
  },
  absentButton: {
    backgroundColor: '#EF4444',
  },
  actionButtonTextContainer: {
    flex: 1,
    marginLeft: 16,
  },
  actionButtonTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  actionButtonSubtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '500',
  },
  cancelButton: {
    paddingVertical: 18,
    alignItems: 'center',
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#64748B',
    fontWeight: '700',
  },
});
