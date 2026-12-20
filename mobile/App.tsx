import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { MaterialIcons } from "@expo/vector-icons";
import { AppProvider, useApp } from "./src/context/AppContext";
import type { MainTabParamList, RootStackParamList } from "./src/navigation";
import { FloatingTabBar } from "./src/components/FloatingTabBar";
import { LoginScreen } from "./src/screens/LoginScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { ScanScreen } from "./src/screens/ScanScreen";
import { RouteScreen } from "./src/screens/RouteScreen";
import { DeliverScreen } from "./src/screens/DeliverScreen";
import { RescheduleScreen } from "./src/screens/RescheduleScreen";
import { HistoryScreen } from "./src/screens/HistoryScreen";
import { AddressScreen } from "./src/screens/AddressScreen";
import { NavigationScreen } from "./src/screens/NavigationScreen";
import { WarehousePackagesScreen } from "./src/screens/WarehousePackagesScreen";
import { COLORS, RADIUS } from "./src/theme";

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tab.Screen name="Beranda" component={HomeScreen} />
      <Tab.Screen name="Rute" component={RouteScreen} />
      <Tab.Screen name="Riwayat" component={HistoryScreen} />
      <Tab.Screen name="Scan" component={ScanScreen} />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { booting, user } = useApp();

  if (booting) {
    return (
      <View style={styles.boot}>
        <View style={styles.bootBadge}>
          <MaterialIcons name="local-shipping" size={30} color={COLORS.onPrimary} />
        </View>
        <ActivityIndicator size="small" color={COLORS.onNavyMuted} />
        <Text style={styles.bootText}>Memuat SAMPAI Petugas...</Text>
      </View>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: COLORS.navy },
          headerTintColor: COLORS.onNavy,
          headerShadowVisible: false,
          headerTitleStyle: { fontWeight: "800", fontSize: 17 },
          headerBackTitle: "Kembali",
        }}
      >
        <Stack.Screen
          name="MainTabs"
          component={MainTabs}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Navigation"
          component={NavigationScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Deliver"
          component={DeliverScreen}
          options={{ title: "Bukti Terima" }}
        />
        <Stack.Screen
          name="Reschedule"
          component={RescheduleScreen}
          options={{ title: "Jadwalkan Ulang" }}
        />
        <Stack.Screen
          name="Address"
          component={AddressScreen}
          options={{ title: "Data Alamat Pengantaran" }}
        />
        <Stack.Screen
          name="WarehousePackages"
          component={WarehousePackagesScreen}
          options={({ route }) => ({ title: `Kel. ${route.params.kelurahan}` })}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AppProvider>
        <RootNavigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    backgroundColor: COLORS.navy,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  bootBadge: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  bootText: {
    color: COLORS.onNavy,
    fontSize: 15,
    fontWeight: "700",
  },
});
