import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  FlatList,
  TextInput,
  RefreshControl,
  Alert,
  ScrollView,
  ActivityIndicator
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { collection, getDocs, query, where, orderBy, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import SuperAdminSidebar from '../components/SuperAdminSidebar';

export default function SuperAdminDashboard({ navigation }) {
  const [sidebarVisible, setSidebarVisible] = useState(false);
  const [users, setUsers] = useState([]);
  const [filteredUsers, setFilteredUsers] = useState([]);
  const [siteData, setSiteData] = useState([]); // Admin-employee relationships by site
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [selectedTab, setSelectedTab] = useState('users'); // 'users' or 'sites'
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalEmployees: 0,
    totalAdmins: 0,
    approvedUsers: 0,
    pendingUsers: 0,
    totalSites: 0
  });

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    filterUsers();
  }, [users, searchQuery, selectedFilter]);

  useEffect(() => {
    calculateStats();
    organizeSiteData();
  }, [users]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const usersQuery = query(
        collection(db, 'users'),
        orderBy('createdAt', 'desc')
      );
      
      const snapshot = await getDocs(usersQuery);
      const usersData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      
      setUsers(usersData);
    } catch (error) {
      console.error('Error fetching users:', error);
      Alert.alert('Error', 'Failed to fetch users data');
    } finally {
      setLoading(false);
    }
  };

  const organizeSiteData = () => {
    // Group users by site location
    const siteMap = {};
    
    users.forEach(user => {
      const siteLocation = user.assignedSiteLocation || 'Unassigned';
      
      if (!siteMap[siteLocation]) {
        siteMap[siteLocation] = {
          siteName: siteLocation,
          admins: [],
          employees: [],
          totalUsers: 0
        };
      }
      
      if (user.type === 'admin') {
        siteMap[siteLocation].admins.push(user);
      } else if (user.type === 'employee') {
        siteMap[siteLocation].employees.push(user);
      }
      
      siteMap[siteLocation].totalUsers++;
    });

    // Convert to array and sort by total users
    const siteArray = Object.values(siteMap).sort((a, b) => b.totalUsers - a.totalUsers);
    setSiteData(siteArray);
  };

  const calculateStats = () => {
    const total = users.length;
    const employees = users.filter(user => user.type === 'employee').length;
    const admins = users.filter(user => user.type === 'admin').length;
    const approved = users.filter(user => user.action === true).length;
    const pending = users.filter(user => user.action === false).length;
    
    // Count unique site locations
    const uniqueSites = new Set(
      users
        .filter(user => user.assignedSiteLocation)
        .map(user => user.assignedSiteLocation)
    ).size;

    setStats({
      totalUsers: total,
      totalEmployees: employees,
      totalAdmins: admins,
      approvedUsers: approved,
      pendingUsers: pending,
      totalSites: uniqueSites
    });
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchUsers();
    setRefreshing(false);
  };

  const filterUsers = () => {
    let filtered = [...users];

    // Apply search filter
    if (searchQuery.trim()) {
      filtered = filtered.filter(user =>
        user.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.jobRole?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.assignedSiteLocation?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    // Apply category filter
    switch (selectedFilter) {
      case 'employee':
        filtered = filtered.filter(user => user.type === 'employee');
        break;
      case 'admin':
        filtered = filtered.filter(user => user.type === 'admin');
        break;
      case 'approved':
        filtered = filtered.filter(user => user.action === true);
        break;
      case 'pending':
        filtered = filtered.filter(user => user.action === false);
        break;
      default:
        // 'all' - no additional filtering
        break;
    }

    setFilteredUsers(filtered);
  };

  const toggleUserStatus = async (userId, currentStatus) => {
    try {
      const userRef = doc(db, 'users', userId);
      await updateDoc(userRef, {
        action: !currentStatus
      });

      // Update local state
      setUsers(prevUsers =>
        prevUsers.map(user =>
          user.id === userId ? { ...user, action: !currentStatus } : user
        )
      );

      Alert.alert(
        'Success',
        `User ${!currentStatus ? 'approved' : 'suspended'} successfully`
      );
    } catch (error) {
      console.error('Error updating user status:', error);
      Alert.alert('Error', 'Failed to update user status');
    }
  };

  const toggleAdminAccess = async (userId, currentAdminAccess) => {
    try {
      const userRef = doc(db, 'users', userId);
      await updateDoc(userRef, {
        adminAccessApproved: !currentAdminAccess
      });

      // Update local state
      setUsers(prevUsers =>
        prevUsers.map(user =>
          user.id === userId ? { ...user, adminAccessApproved: !currentAdminAccess } : user
        )
      );

      Alert.alert(
        'Success',
        `Admin access ${!currentAdminAccess ? 'granted' : 'revoked'} successfully`
      );
    } catch (error) {
      console.error('Error updating admin access:', error);
      Alert.alert('Error', 'Failed to update admin access');
    }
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

  const renderTabButton = (tab, label, icon) => (
    <TouchableOpacity
      style={[
        styles.tabButton,
        selectedTab === tab && styles.activeTabButton
      ]}
      onPress={() => setSelectedTab(tab)}
    >
      <Ionicons 
        name={icon} 
        size={18} 
        color={selectedTab === tab ? '#ffffff' : '#2196F3'} 
      />
      <Text style={[
        styles.tabButtonText,
        selectedTab === tab && styles.activeTabButtonText
      ]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderFilterButton = (filter, label, icon) => (
    <TouchableOpacity
      style={[
        styles.filterButton,
        selectedFilter === filter && styles.activeFilterButton
      ]}
      onPress={() => setSelectedFilter(filter)}
    >
      <Ionicons 
        name={icon} 
        size={16} 
        color={selectedFilter === filter ? '#ffffff' : '#2196F3'} 
      />
      <Text style={[
        styles.filterButtonText,
        selectedFilter === filter && styles.activeFilterButtonText
      ]}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderUserItem = ({ item }) => {
    const getRandomStatus = () => {
      const statuses = ['Online', 'Offline', 'Away'];
      const statusColors = {
        'Online': '#4CAF50',
        'Offline': '#666',
        'Away': '#FF9800'
      };
      const randomStatus = statuses[Math.floor(Math.random() * statuses.length)];
      return { status: randomStatus, color: statusColors[randomStatus] };
    };

    const { status, color } = getRandomStatus();
    const formatDate = (date) => {
      if (!date) return 'N/A';
      const dateObj = date.toDate ? date.toDate() : new Date(date);
      return dateObj.toLocaleDateString();
    };

    return (
      <View style={styles.userCard}>
        <View style={styles.userHeader}>
          <View style={styles.userAvatarContainer}>
            <View style={styles.userAvatar}>
              <Text style={styles.userAvatarText}>
                {item.name ? item.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : 'N/A'}
              </Text>
            </View>
            <View style={[styles.onlineIndicator, { backgroundColor: color }]} />
          </View>
          
          <View style={styles.userMainInfo}>
            <View style={styles.userNameRow}>
              <Text style={styles.userName}>{item.name || 'N/A'}</Text>
              <View style={styles.badgesContainer}>
                <View style={[
                  styles.userTypeBadge,
                  item.type === 'admin' ? styles.adminBadge : styles.employeeBadge
                ]}>
                  <Text style={styles.userTypeText}>
                    {item.type === 'admin' ? 'Admin' : 'Employee'}
                  </Text>
                </View>
                
                <View style={[
                  styles.statusBadge,
                  item.action ? styles.approvedBadge : styles.pendingBadge
                ]}>
                  <Text style={styles.statusText}>
                    {item.action ? 'Approved' : 'Pending'}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.userDetailsGrid}>
              <View style={styles.userDetailItem}>
                <Ionicons name="mail" size={14} color="#666" />
                <Text style={styles.userDetailText}>{item.email || 'N/A'}</Text>
              </View>
              
              <View style={styles.userDetailItem}>
                <Ionicons name="call" size={14} color="#666" />
                <Text style={styles.userDetailText}>{item.phoneNumber || 'N/A'}</Text>
              </View>
              
              <View style={styles.userDetailItem}>
                <Ionicons name="briefcase" size={14} color="#666" />
                <Text style={styles.userDetailText}>{item.jobRole || 'N/A'}</Text>
              </View>
              
              <View style={styles.userDetailItem}>
                <Ionicons name="location" size={14} color="#666" />
                <Text style={styles.userDetailText}>{item.assignedSiteLocation || 'N/A'}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.userActions}>
          <TouchableOpacity
            style={[
              styles.actionButton,
              item.action ? styles.suspendButton : styles.approveButton
            ]}
            onPress={() => toggleUserStatus(item.id, item.action)}
          >
            <Ionicons 
              name={item.action ? 'close-circle' : 'checkmark-circle'} 
              size={16} 
              color="#ffffff" 
            />
            <Text style={styles.actionButtonText}>
              {item.action ? 'Suspend' : 'Approve'}
            </Text>
          </TouchableOpacity>

          {item.type === 'admin' && (
            <TouchableOpacity
              style={[
                styles.actionButton,
                item.adminAccessApproved ? styles.revokeButton : styles.grantButton
              ]}
              onPress={() => toggleAdminAccess(item.id, item.adminAccessApproved)}
            >
              <Ionicons 
                name={item.adminAccessApproved ? 'remove-circle' : 'add-circle'} 
                size={16} 
                color="#ffffff" 
              />
              <Text style={styles.actionButtonText}>
                {item.adminAccessApproved ? 'Revoke Admin' : 'Grant Admin'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const renderSiteItem = ({ item }) => {
    return (
      <View style={styles.siteCard}>
        <View style={styles.siteHeader}>
          <View style={styles.siteIconContainer}>
            <Ionicons name="business" size={24} color="#2196F3" />
          </View>
          
          <View style={styles.siteMainInfo}>
            <Text style={styles.siteName}>{item.siteName}</Text>
            <Text style={styles.siteStats}>
              {item.admins.length} Admin{item.admins.length !== 1 ? 's' : ''} • {item.employees.length} Employee{item.employees.length !== 1 ? 's' : ''}
            </Text>
          </View>
          
          <View style={styles.siteTotalBadge}>
            <Text style={styles.siteTotalText}>{item.totalUsers}</Text>
          </View>
        </View>

        {/* Admins Section */}
        {item.admins.length > 0 && (
          <View style={styles.siteSection}>
            <Text style={styles.siteSectionTitle}>
              <Ionicons name="shield-checkmark" size={14} color="#FF6B6B" /> 
              {' '}Admins ({item.admins.length})
            </Text>
            {item.admins.map(admin => (
              <View key={admin.id} style={styles.siteUserItem}>
                <View style={styles.siteUserAvatar}>
                  <Text style={styles.siteUserAvatarText}>
                    {admin.name ? admin.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : 'A'}
                  </Text>
                </View>
                <View style={styles.siteUserInfo}>
                  <Text style={styles.siteUserName}>{admin.name || 'N/A'}</Text>
                  <Text style={styles.siteUserRole}>{admin.jobRole || 'Admin'}</Text>
                </View>
                <View style={[
                  styles.siteUserStatus,
                  admin.action ? styles.siteUserApproved : styles.siteUserPending
                ]}>
                  <Text style={styles.siteUserStatusText}>
                    {admin.action ? 'Active' : 'Pending'}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Employees Section */}
        {item.employees.length > 0 && (
          <View style={styles.siteSection}>
            <Text style={styles.siteSectionTitle}>
              <Ionicons name="people" size={14} color="#4CAF50" /> 
              {' '}Employees ({item.employees.length})
            </Text>
            {item.employees.slice(0, 5).map(employee => (
              <View key={employee.id} style={styles.siteUserItem}>
                <View style={[styles.siteUserAvatar, styles.employeeAvatar]}>
                  <Text style={styles.siteUserAvatarText}>
                    {employee.name ? employee.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : 'E'}
                  </Text>
                </View>
                <View style={styles.siteUserInfo}>
                  <Text style={styles.siteUserName}>{employee.name || 'N/A'}</Text>
                  <Text style={styles.siteUserRole}>{employee.jobRole || 'Employee'}</Text>
                </View>
                <View style={[
                  styles.siteUserStatus,
                  employee.action ? styles.siteUserApproved : styles.siteUserPending
                ]}>
                  <Text style={styles.siteUserStatusText}>
                    {employee.action ? 'Active' : 'Pending'}
                  </Text>
                </View>
              </View>
            ))}
            
            {item.employees.length > 5 && (
              <Text style={styles.siteMoreText}>
                +{item.employees.length - 5} more employees
              </Text>
            )}
          </View>
        )}

        {item.admins.length === 0 && item.employees.length === 0 && (
          <View style={styles.siteEmptySection}>
            <Ionicons name="people-outline" size={32} color="#ccc" />
            <Text style={styles.siteEmptyText}>No users assigned to this site</Text>
          </View>
        )}
      </View>
    );
  };

  const getFilterCount = (filter) => {
    switch (filter) {
      case 'employee':
        return users.filter(user => user.type === 'employee').length;
      case 'admin':
        return users.filter(user => user.type === 'admin').length;
      case 'approved':
        return users.filter(user => user.action === true).length;
      case 'pending':
        return users.filter(user => user.action === false).length;
      default:
        return users.length;
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#2196F3" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          onPress={() => setSidebarVisible(true)}
          style={styles.menuButton}
        >
          <Ionicons name="menu" size={24} color="#ffffff" />
        </TouchableOpacity>
        
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Super Admin</Text>
          <Text style={styles.headerSubtitle}>System Management</Text>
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
          <Text style={styles.welcomeTitle}>Welcome back, Super Admin!</Text>
          <Text style={styles.welcomeText}>
            System overview and user management dashboard
          </Text>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsContainer}>
          <Text style={styles.sectionTitle}>System Overview</Text>
          <View style={styles.statsGrid}>
            {renderStatCard('Total Users', stats.totalUsers, 'people', '#2196F3')}
            {renderStatCard('Employees', stats.totalEmployees, 'person', '#4CAF50')}
            {renderStatCard('Admins', stats.totalAdmins, 'shield-checkmark', '#FF6B6B')}
            {renderStatCard('Approved', stats.approvedUsers, 'checkmark-circle', '#4CAF50')}
            {renderStatCard('Pending', stats.pendingUsers, 'time', '#FF9800')}
            {renderStatCard('Total Sites', stats.totalSites, 'business', '#9C27B0')}
          </View>
        </View>

        {/* Tab Navigation */}
        <View style={styles.tabsContainer}>
          {renderTabButton('users', 'All Users', 'people')}
          {renderTabButton('sites', 'Site Management', 'business')}
        </View>

        {selectedTab === 'users' && (
          <>
            {/* Search Bar */}
            <View style={styles.searchContainer}>
              <View style={styles.searchInputContainer}>
                <Ionicons name="search" size={20} color="#666" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search by name, email, job role, or location..."
                  placeholderTextColor="#999"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
                {searchQuery ? (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <Ionicons name="close-circle" size={20} color="#666" />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Filter Buttons */}
            <View style={styles.filtersContainer}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {renderFilterButton('all', `All (${getFilterCount('all')})`, 'people')}
                {renderFilterButton('employee', `Employee (${getFilterCount('employee')})`, 'person')}
                {renderFilterButton('admin', `Admin (${getFilterCount('admin')})`, 'shield-checkmark')}
                {renderFilterButton('approved', `Approved (${getFilterCount('approved')})`, 'checkmark-circle')}
                {renderFilterButton('pending', `Pending (${getFilterCount('pending')})`, 'time')}
              </ScrollView>
            </View>

            {/* Users List */}
            <View style={styles.usersSection}>
              <Text style={styles.sectionTitle}>
                User Management ({filteredUsers.length} users)
              </Text>
              
              {loading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color="#2196F3" />
                  <Text style={styles.loadingText}>Loading users...</Text>
                </View>
              ) : (
                <FlatList
                  data={filteredUsers}
                  keyExtractor={(item) => item.id}
                  renderItem={renderUserItem}
                  scrollEnabled={false}
                  ItemSeparatorComponent={() => <View style={styles.separator} />}
                  ListEmptyComponent={() => (
                    <View style={styles.emptyContainer}>
                      <Ionicons name="people-outline" size={60} color="#ccc" />
                      <Text style={styles.emptyText}>No users found</Text>
                      <Text style={styles.emptySubText}>
                        {searchQuery || selectedFilter !== 'all' 
                          ? 'Try adjusting your search or filter'
                          : 'Add some employees or admins to get started'
                        }
                      </Text>
                    </View>
                  )}
                />
              )}
            </View>
          </>
        )}

        {selectedTab === 'sites' && (
          <View style={styles.sitesSection}>
            <Text style={styles.sectionTitle}>
              Site Management ({siteData.length} locations)
            </Text>
            
            {loading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#2196F3" />
                <Text style={styles.loadingText}>Loading site data...</Text>
              </View>
            ) : (
              <FlatList
                data={siteData}
                keyExtractor={(item) => item.siteName}
                renderItem={renderSiteItem}
                scrollEnabled={false}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
                ListEmptyComponent={() => (
                  <View style={styles.emptyContainer}>
                    <Ionicons name="business-outline" size={60} color="#ccc" />
                    <Text style={styles.emptyText}>No sites found</Text>
                    <Text style={styles.emptySubText}>
                      Users need to be assigned to site locations
                    </Text>
                  </View>
                )}
              />
            )}
          </View>
        )}
      </ScrollView>

      {/* Sidebar */}
      <SuperAdminSidebar
        visible={sidebarVisible}
        onClose={() => setSidebarVisible(false)}
        navigation={navigation}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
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
    color: '#64748B',
    lineHeight: 24,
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
    marginBottom: 8,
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
  tabsContainer: {
    flexDirection: 'row',
    marginHorizontal: 24,
    marginBottom: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
  },
  activeTabButton: {
    backgroundColor: '#2196F3',
    shadowColor: '#2196F3',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  tabButtonText: {
    fontSize: 15,
    color: '#64748B',
    marginLeft: 8,
    fontWeight: '700',
  },
  activeTabButtonText: {
    color: '#FFFFFF',
  },
  searchContainer: {
    marginHorizontal: 24,
    marginBottom: 20,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    marginLeft: 12,
    color: '#0F172A',
  },
  filtersContainer: {
    paddingHorizontal: 24,
    marginBottom: 24,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginRight: 12,
    backgroundColor: '#FFFFFF',
  },
  activeFilterButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#2196F3',
  },
  filterButtonText: {
    fontSize: 13,
    color: '#64748B',
    marginLeft: 6,
    fontWeight: '600',
  },
  activeFilterButtonText: {
    color: '#2196F3',
    fontWeight: '700',
  },
  usersSection: {
    marginHorizontal: 24,
    marginBottom: 40,
  },
  sitesSection: {
    marginHorizontal: 24,
    marginBottom: 40,
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#64748B',
    fontWeight: '500',
  },
  userCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  userHeader: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  userAvatarContainer: {
    position: 'relative',
    marginRight: 16,
  },
  userAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E0E7FF',
  },
  userAvatarText: {
    fontSize: 20,
    fontWeight: '800',
    color: '#4F46E5',
    letterSpacing: 1,
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  userMainInfo: {
    flex: 1,
  },
  userNameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
    letterSpacing: -0.5,
  },
  badgesContainer: {
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 6,
  },
  userTypeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  adminBadge: {
    backgroundColor: '#FEF2F2',
  },
  employeeBadge: {
    backgroundColor: '#F0FDF4',
  },
  userTypeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
    textTransform: 'uppercase',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  approvedBadge: {
    backgroundColor: '#4CAF50',
  },
  pendingBadge: {
    backgroundColor: '#F59E0B',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    textTransform: 'uppercase',
  },
  userDetailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  userDetailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    width: '48%',
  },
  userDetailText: {
    fontSize: 12,
    color: '#475569',
    marginLeft: 8,
    flex: 1,
    fontWeight: '500',
  },
  userActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  approveButton: {
    backgroundColor: '#4CAF50',
  },
  suspendButton: {
    backgroundColor: '#EF4444',
  },
  grantButton: {
    backgroundColor: '#2196F3',
  },
  revokeButton: {
    backgroundColor: '#F59E0B',
  },
  actionButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    marginLeft: 6,
  },
  siteCard: {
    backgroundColor: '#FFFFFF',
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
  siteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  siteIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  siteMainInfo: {
    flex: 1,
  },
  siteName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
    letterSpacing: -0.5,
  },
  siteStats: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  siteTotalBadge: {
    backgroundColor: '#2196F3',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  siteTotalText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  siteSection: {
    marginBottom: 20,
  },
  siteSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  siteUserItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    marginBottom: 8,
  },
  siteUserAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FCA5A5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  employeeAvatar: {
    backgroundColor: '#86EFAC',
  },
  siteUserAvatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  siteUserInfo: {
    flex: 1,
  },
  siteUserName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
  },
  siteUserRole: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  siteUserStatus: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  siteUserApproved: {
    backgroundColor: '#DCFCE7',
  },
  siteUserPending: {
    backgroundColor: '#FEF3C7',
  },
  siteUserStatusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  siteMoreText: {
    fontSize: 13,
    color: '#2196F3',
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 12,
  },
  siteEmptySection: {
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
  },
  siteEmptyText: {
    fontSize: 15,
    color: '#64748B',
    marginTop: 12,
    fontWeight: '500',
  },
  separator: {
    height: 16,
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#475569',
    marginTop: 16,
    marginBottom: 6,
  },
  emptySubText: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 22,
  },
});