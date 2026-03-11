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
  Dimensions
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthProvider';

const { width } = Dimensions.get('window');

export default function DashboardScreen({ navigation }) {
  const { user } = useAuth();
  const [employeeProfile, setEmployeeProfile] = useState(null);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [stats, setStats] = useState({
    totalDays: 0,
    presentDays: 0,
    absentDays: 0,
    attendancePercentage: 0
  });
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth());
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());

  useEffect(() => {
    if (user) {
      fetchEmployeeProfile();
    }
  }, [user]);

  useEffect(() => {
    if (employeeProfile) {
      fetchAttendanceRecords();
    }
  }, [employeeProfile, currentMonth, currentYear]);

  const fetchEmployeeProfile = async () => {
    try {
      const usersQuery = query(
        collection(db, 'users'),
        where('uid', '==', user.uid)
      );
      
      const querySnapshot = await getDocs(usersQuery);
      
      if (!querySnapshot.empty) {
        const userData = querySnapshot.docs[0].data();
        const userDoc = querySnapshot.docs[0];
        
        const profile = {
          id: userDoc.id,
          ...userData
        };
        
        setEmployeeProfile(profile);
      } else {
        Alert.alert('Error', 'Employee profile not found');
      }
    } catch (error) {
      console.error('Error fetching employee profile:', error);
      Alert.alert('Error', 'Failed to load employee profile');
    }
  };

  const fetchAttendanceRecords = async () => {
    if (!employeeProfile?.employeeId) {
      console.log('No employee ID found');
      return;
    }

    setLoading(true);
    try {
      console.log('Fetching attendance for employee:', employeeProfile.employeeId);
      
      // Use simple query without orderBy to avoid index requirement
      const attendanceQuery = query(
        collection(db, 'attendance'),
        where('employeeId', '==', employeeProfile.employeeId)
      );
      
      const snapshot = await getDocs(attendanceQuery);
      console.log('Found attendance records:', snapshot.size);
      
      const attendanceData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      // Sort and filter client-side
      const sortedData = attendanceData.sort((a, b) => {
        if (!a.timestamp || !b.timestamp) return 0;
        const dateA = a.timestamp.toDate();
        const dateB = b.timestamp.toDate();
        return dateB - dateA; // Most recent first
      });

      // Filter for current month/year
      const filteredData = sortedData.filter(record => {
        if (!record.timestamp) return false;
        const recordDate = record.timestamp.toDate();
        return recordDate.getMonth() === currentMonth && 
               recordDate.getFullYear() === currentYear;
      });

      console.log('Filtered records for current month:', filteredData.length);
      setAttendanceRecords(filteredData.slice(0, 50)); // Limit to 50 records
      calculateStats(filteredData);
      
    } catch (error) {
      console.error('Error fetching attendance records:', error);
      Alert.alert(
        'Error', 
        'Failed to fetch attendance records. Please check your connection and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (records) => {
    const today = new Date();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const currentDate = today.getDate();
    
    // Calculate working days - only count up to current date for current month
    let workingDays;
    if (currentMonth === today.getMonth() && currentYear === today.getFullYear()) {
      workingDays = currentDate;
    } else {
      workingDays = daysInMonth;
    }
    
    const presentDays = records.filter(record => record.status === 'Present').length;
    const absentDays = Math.max(0, workingDays - presentDays);
    const attendancePercentage = workingDays > 0 ? ((presentDays / workingDays) * 100).toFixed(1) : 0;

    console.log('Stats calculated:', { workingDays, presentDays, absentDays, attendancePercentage });

    setStats({
      totalDays: workingDays,
      presentDays: presentDays,
      absentDays: absentDays,
      attendancePercentage: parseFloat(attendancePercentage)
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (employeeProfile) {
        await fetchAttendanceRecords();
      } else {
        await fetchEmployeeProfile();
      }
    } catch (error) {
      console.error('Refresh error:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const navigateToAttendanceScreen = () => {
    navigation.navigate('AttendanceScreen', {
      employeeData: employeeProfile
    });
  };

  const navigateToProfile = () => {
    navigation.navigate('ProfileScreen');
  };

  const getMonthName = (monthIndex) => {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return months[monthIndex];
  };

  const changeMonth = (direction) => {
    if (direction === 'prev') {
      if (currentMonth === 0) {
        setCurrentMonth(11);
        setCurrentYear(currentYear - 1);
      } else {
        setCurrentMonth(currentMonth - 1);
      }
    } else {
      if (currentMonth === 11) {
        setCurrentMonth(0);
        setCurrentYear(currentYear + 1);
      } else {
        setCurrentMonth(currentMonth + 1);
      }
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return 'N/A';
    try {
      const date = timestamp.toDate();
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch (error) {
      console.error('Date formatting error:', error);
      return 'Invalid Date';
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return 'N/A';
    try {
      const date = timestamp.toDate();
      return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } catch (error) {
      console.error('Time formatting error:', error);
      return 'Invalid Time';
    }
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'present':
        return '#4CAF50';
      case 'absent':
        return '#F44336';
      case 'late':
        return '#FF9800';
      default:
        return '#666';
    }
  };

  const renderStatCard = (title, value, icon, color, subtitle = '') => (
    <View style={[styles.statCard, { borderLeftColor: color }]}>
      <View style={styles.statContent}>
        <View style={styles.statTextContainer}>
          <Text style={styles.statTitle}>{title}</Text>
          <Text style={[styles.statValue, { color }]}>{value}</Text>
          {subtitle ? <Text style={styles.statSubtitle}>{subtitle}</Text> : null}
        </View>
        <View style={[styles.statIcon, { backgroundColor: color + '20' }]}>
          <Ionicons name={icon} size={24} color={color} />
        </View>
      </View>
    </View>
  );

  const renderAttendanceItem = ({ item }) => {
    const statusColor = getStatusColor(item.status);
    
    return (
      <View style={styles.attendanceCard}>
        <View style={styles.attendanceHeader}>
          <View style={styles.attendanceDateContainer}>
            <Text style={styles.attendanceDate}>{formatDate(item.timestamp)}</Text>
            <Text style={styles.attendanceTime}>{formatTime(item.timestamp)}</Text>
          </View>
          
          <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
            <Text style={styles.statusText}>{item.status || 'Unknown'}</Text>
          </View>
        </View>

        <View style={styles.attendanceDetails}>
          <View style={styles.attendanceDetailItem}>
            <Ionicons name="location" size={16} color="#666" />
            <Text style={styles.attendanceDetailText}>
              {item.assignedSiteLocation || 'N/A'}
            </Text>
          </View>

          {item.confidence && (
            <View style={styles.attendanceDetailItem}>
              <Ionicons name="checkmark-circle" size={16} color="#4CAF50" />
              <Text style={styles.attendanceDetailText}>
                Face Match: {(item.confidence * 100).toFixed(1)}%
              </Text>
            </View>
          )}

          {item.distanceFromSite && (
            <View style={styles.attendanceDetailItem}>
              <Ionicons name="navigate" size={16} color="#2196F3" />
              <Text style={styles.attendanceDetailText}>
                Distance: {Math.round(item.distanceFromSite)}m from site
              </Text>
            </View>
          )}

          {item.markedByName && (
            <View style={styles.attendanceDetailItem}>
              <Ionicons name="person" size={16} color="#FF9800" />
              <Text style={styles.attendanceDetailText}>
                Marked by: {item.markedByName}
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  if (!employeeProfile) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#2196F3" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2196F3" />
          <Text style={styles.loadingText}>Loading employee profile...</Text>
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
          <Text style={styles.headerTitle}>Employee Dashboard</Text>
          <Text style={styles.headerSubtitle}>
            {employeeProfile.name} - {employeeProfile.jobRole}
          </Text>
        </View>
        
        <TouchableOpacity style={styles.profileButton} onPress={navigateToProfile}>
          <View style={styles.profileAvatar}>
            <Text style={styles.profileAvatarText}>
              {employeeProfile.name ? employeeProfile.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : 'E'}
            </Text>
          </View>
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
            Welcome back, {employeeProfile.name?.split(' ')[0] || 'Employee'}!
          </Text>
          <Text style={styles.welcomeText}>
            Working at {employeeProfile.assignedSiteLocation || 'your assigned location'}
          </Text>
          <Text style={styles.welcomeSubtext}>
            Track your attendance and stay updated with your work schedule
          </Text>
        </View>

        {/* Month Navigation */}
        <View style={styles.monthNavigation}>
          <TouchableOpacity onPress={() => changeMonth('prev')} style={styles.monthNavButton}>
            <Ionicons name="chevron-back" size={20} color="#2196F3" />
          </TouchableOpacity>
          
          <Text style={styles.monthText}>
            {getMonthName(currentMonth)} {currentYear}
          </Text>
          
          <TouchableOpacity onPress={() => changeMonth('next')} style={styles.monthNavButton}>
            <Ionicons name="chevron-forward" size={20} color="#2196F3" />
          </TouchableOpacity>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsContainer}>
          <Text style={styles.sectionTitle}>This Month's Overview</Text>
          <View style={styles.statsGrid}>
            {renderStatCard('Total Days', stats.totalDays, 'calendar', '#2196F3')}
            {renderStatCard('Present', stats.presentDays, 'checkmark-circle', '#4CAF50')}
            {renderStatCard('Absent', stats.absentDays, 'close-circle', '#F44336')}
            {renderStatCard('Attendance', `${stats.attendancePercentage}%`, 'analytics', '#FF9800')}
          </View>
        </View>

        {/* Recent Attendance */}
        <View style={styles.attendanceContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Attendance</Text>
            <TouchableOpacity>
              <Text style={styles.viewAllText}>View All ({attendanceRecords.length})</Text>
            </TouchableOpacity>
          </View>
          
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#2196F3" />
              <Text style={styles.loadingText}>Loading attendance...</Text>
            </View>
          ) : (
            <FlatList
              data={attendanceRecords.slice(0, 10)}
              keyExtractor={(item) => item.id}
              renderItem={renderAttendanceItem}
              scrollEnabled={false}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              ListEmptyComponent={() => (
                <View style={styles.emptyContainer}>
                  <Ionicons name="calendar-outline" size={48} color="#ccc" />
                  <Text style={styles.emptyText}>No attendance records found</Text>
                  <Text style={styles.emptySubtext}>
                    Start marking your attendance to see records here
                  </Text>
                </View>
              )}
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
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
  profileButton: {
    padding: 4,
  },
  profileAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  profileAvatarText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  content: {
    flex: 1,
  },
  welcomeCard: {
    backgroundColor: '#ffffff',
    margin: 20,
    padding: 20,
    borderRadius: 15,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  welcomeTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
  },
  welcomeText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
  },
  welcomeSubtext: {
    fontSize: 12,
    color: '#999',
    lineHeight: 16,
  },
  monthNavigation: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 20,
    marginBottom: 20,
    backgroundColor: '#ffffff',
    paddingVertical: 15,
    borderRadius: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  monthNavButton: {
    padding: 8,
  },
  monthText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginHorizontal: 20,
    minWidth: 150,
    textAlign: 'center',
  },
  statsContainer: {
    marginHorizontal: 20,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  statCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 15,
    width: (width - 50) / 2,
    borderLeftWidth: 4,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    marginBottom: 10,
  },
  statContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statTextContainer: {
    flex: 1,
  },
  statTitle: {
    fontSize: 12,
    color: '#666',
    marginBottom: 5,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  statSubtitle: {
    fontSize: 10,
    color: '#999',
    marginTop: 2,
  },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  attendanceContainer: {
    marginHorizontal: 20,
    marginBottom: 30,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  viewAllText: {
    fontSize: 14,
    color: '#2196F3',
    fontWeight: '500',
  },
  attendanceCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 15,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  attendanceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  attendanceDateContainer: {
    flex: 1,
  },
  attendanceDate: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  attendanceTime: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
  },
  statusText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  attendanceDetails: {
    gap: 5,
  },
  attendanceDetailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  attendanceDetailText: {
    fontSize: 12,
    color: '#666',
    flex: 1,
  },
  separator: {
    height: 10,
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#666',
    marginTop: 10,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    marginTop: 5,
    textAlign: 'center',
    lineHeight: 20,
  },
});