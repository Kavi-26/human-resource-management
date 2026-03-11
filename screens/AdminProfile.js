import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  Alert, 
  StatusBar,
  ScrollView,
  ActivityIndicator,
  SafeAreaView
} from 'react-native';
import { signOut } from 'firebase/auth';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { useAuth } from '../contexts/AuthProvider';
import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity } from 'react-native';

export default function AdminProfile({ navigation }) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  
  // User profile data
  const [profileData, setProfileData] = useState({
    name: '',
    email: '',
    phoneNumber: '',
    jobRole: '',
    assignedSiteLocation: '',
    workingSchedule: '',
    type: '',
    action: false,
    adminAccessApproved: false,
    createdAt: null
  });

  useEffect(() => {
    if (user) {
      fetchUserProfile();
    }
  }, [user]);

  const fetchUserProfile = async () => {
    setLoading(true);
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
        
        setProfileData(profile);
      } else {
        Alert.alert('Error', 'Admin profile not found');
      }
    } catch (error) {
      console.error('Error fetching admin profile:', error);
      Alert.alert('Error', 'Failed to load profile data');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            try {
              await signOut(auth);
            } catch (error) {
              Alert.alert('Error', 'Failed to sign out');
            }
          },
        },
      ]
    );
  };

  const getInitials = (name) => {
    if (!name) return 'A';
    return name
      .split(' ')
      .map(word => word.charAt(0).toUpperCase())
      .join('')
      .slice(0, 2);
  };

  const formatDate = (date) => {
    if (!date) return 'Not available';
    const dateObj = date.toDate ? date.toDate() : new Date(date);
    return dateObj.toLocaleDateString();
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#2196F3" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2196F3" />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#2196F3" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Admin Profile</Text>
          <Text style={styles.headerSubtitle}>View your account details</Text>
        </View>
      </View>
      
      <ScrollView 
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Avatar */}
        <View style={styles.avatarContainer}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {getInitials(profileData.name)}
            </Text>
          </View>
          
          {/* Status Badges */}
          <View style={styles.badgesContainer}>
            <View style={styles.adminBadge}>
              <Ionicons name="shield-checkmark" size={14} color="#ffffff" />
              <Text style={styles.badgeText}>Admin</Text>
            </View>
            
            <View style={[
              styles.statusBadge,
              profileData.adminAccessApproved ? styles.approvedBadge : styles.pendingBadge
            ]}>
              <Text style={styles.statusText}>
                {profileData.adminAccessApproved ? 'Approved' : 'Pending'}
              </Text>
            </View>
          </View>
        </View>

        {/* Profile Information */}
        <View style={styles.form}>
          {/* Name */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Full Name</Text>
            <View style={styles.displayField}>
              <Text style={styles.displayText}>{profileData.name || 'Not provided'}</Text>
            </View>
          </View>

          {/* Email */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email Address</Text>
            <View style={styles.displayField}>
              <Text style={styles.displayText}>{profileData.email || 'Not provided'}</Text>
            </View>
          </View>

          {/* Phone Number */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Phone Number</Text>
            <View style={styles.displayField}>
              <Text style={styles.displayText}>{profileData.phoneNumber || 'Not provided'}</Text>
            </View>
          </View>

          {/* Job Role */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Job Role</Text>
            <View style={styles.displayField}>
              <Text style={styles.displayText}>{profileData.jobRole || 'Not provided'}</Text>
            </View>
          </View>

          {/* Assigned Site Location */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Assigned Site Location</Text>
            <View style={styles.displayField}>
              <Text style={styles.displayText}>{profileData.assignedSiteLocation || 'Not provided'}</Text>
            </View>
          </View>

          {/* Working Schedule */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Working Schedule</Text>
            <View style={[styles.displayField, styles.multilineField]}>
              <Text style={styles.displayText}>{profileData.workingSchedule || 'Not provided'}</Text>
            </View>
          </View>

          {/* Admin Access Status */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Admin Access Status</Text>
            <View style={styles.displayField}>
              <Text style={[
                styles.displayText,
                { color: profileData.adminAccessApproved ? '#4CAF50' : '#FF9800' }
              ]}>
                {profileData.adminAccessApproved ? 'Access Granted' : 'Pending Approval'}
              </Text>
            </View>
          </View>

          {/* Account Created Date */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Account Created</Text>
            <View style={styles.displayField}>
              <Text style={styles.displayText}>{formatDate(profileData.createdAt)}</Text>
            </View>
          </View>
        </View>

        {/* Sign Out Button */}
        <View style={styles.footer}>
          <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
            <Ionicons name="log-out" size={20} color="#ffffff" />
            <Text style={styles.signOutButtonText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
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
    backgroundColor: '#F8FAFC',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#64748B',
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
    zIndex: 10,
  },
  backButton: {
    padding: 8,
    marginRight: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 12,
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
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  avatarContainer: {
    alignItems: 'center',
    paddingTop: 32,
    paddingBottom: 24,
    backgroundColor: '#FFFFFF',
    marginHorizontal: 24,
    marginTop: -20,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    zIndex: 5,
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#FFFFFF',
    shadowColor: '#2196F3',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
    marginBottom: 20,
  },
  avatarText: {
    fontSize: 40,
    fontWeight: '800',
    color: '#2196F3',
    letterSpacing: 1,
  },
  badgesContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    gap: 6,
  },
  badgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2196F3',
    textTransform: 'uppercase',
  },
  statusBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    justifyContent: 'center',
  },
  approvedBadge: {
    backgroundColor: '#DCFCE7',
  },
  pendingBadge: {
    backgroundColor: '#FEF3C7',
  },
  statusText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
  },
  form: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 24,
    marginTop: 24,
    marginBottom: 32,
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  inputGroup: {
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 8,
    fontWeight: '600',
  },
  displayField: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#F8FAFC',
  },
  multilineField: {
    minHeight: 80,
    justifyContent: 'flex-start',
  },
  displayText: {
    fontSize: 16,
    color: '#0F172A',
    fontWeight: '500',
  },
  footer: {
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  signOutButton: {
    backgroundColor: '#FEF2F2',
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  signOutButtonText: {
    color: '#EF4444',
    fontSize: 16,
    fontWeight: '700',
  },
});