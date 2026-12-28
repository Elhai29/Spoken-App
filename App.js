import 'react-native-gesture-handler';
import React, { useState, useEffect } from 'react';
import { TouchableOpacity } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import HomeScreen from './HomeScreen';
import ParticipantsScreen from './ParticipantsScreen';
import ContactScreen from './ContactScreen';
import AuthScreen from './AuthScreen';
import { ADMIN_USERNAME } from './data';

const Drawer = createDrawerNavigator();
const SESSION_KEY = 'spoken-session-user';

export default function App() {
  // ברירת המחדל היא אורח: צופים בלי חשבון, ופעולות עריכה מוסתרות.
  const [userName, setUserName] = useState(null);

  useEffect(() => {
    AsyncStorage.getItem(SESSION_KEY)
      .then((saved) => {
        if (saved) setUserName(saved);
      })
      .catch(() => {});
  }, []);

  const isAdmin = userName === ADMIN_USERNAME;

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Drawer.Navigator
          screenOptions={({ navigation }) => ({
            drawerPosition: 'right',
            headerTitleAlign: 'center',
            headerRight: () => (
              <TouchableOpacity
                style={{ marginRight: 20, padding: 6 }}
                onPress={() => navigation.toggleDrawer()}
                accessibilityRole="button"
                accessibilityLabel="פתיחת התפריט"
              >
                <MaterialCommunityIcons name="menu" size={32} color="#1A1A1A" />
              </TouchableOpacity>
            ),
            headerLeft: () => null,
            drawerLabelStyle: {
              fontSize: 18,
              fontWeight: 'bold',
              textAlign: 'right',
            },
            drawerActiveTintColor: '#D32F2F',
          })}
        >
          <Drawer.Screen
            name="Home"
            options={{
              title: 'מסך ראשי',
              drawerIcon: ({ color, size }) => (
                <MaterialCommunityIcons name="home" size={size} color={color} />
              ),
            }}
          >
            {() => <HomeScreen userName={userName} isAdmin={isAdmin} />}
          </Drawer.Screen>

          <Drawer.Screen
            name="Participants"
            options={{
              title: 'רשימת משתתפים',
              drawerIcon: ({ color, size }) => (
                <MaterialCommunityIcons name="account-music" size={size} color={color} />
              ),
            }}
          >
            {() => <ParticipantsScreen />}
          </Drawer.Screen>

          <Drawer.Screen
            name="Contact"
            options={{
              title: 'דברו איתנו',
              drawerIcon: ({ color, size }) => (
                <MaterialCommunityIcons name="microphone-variant" size={size} color={color} />
              ),
            }}
          >
            {() => <ContactScreen />}
          </Drawer.Screen>

          <Drawer.Screen
            name="Auth"
            options={{
              title: userName ? 'החשבון שלי' : 'התחברות',
              drawerIcon: ({ color, size }) => (
                <MaterialCommunityIcons
                  name={userName ? 'account-circle' : 'login'}
                  size={size}
                  color={color}
                />
              ),
            }}
          >
            {() => (
              <AuthScreen
                userName={userName}
                onLogin={setUserName}
                onLogout={() => setUserName(null)}
              />
            )}
          </Drawer.Screen>
        </Drawer.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
