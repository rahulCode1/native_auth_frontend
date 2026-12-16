import React, { useEffect, useState } from "react";
import {
  SafeAreaView,
  View,
  Text,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from "react-native";
import {
  GoogleSignin,
  GoogleSigninButton,
  statusCodes,
  isSuccessResponse,
  isCancelledResponse,
  isErrorWithCode,
} from "@react-native-google-signin/google-signin";
import AsyncStorage from "@react-native-async-storage/async-storage";

const WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  "702115483866-34qb2su64dprl4bvm9lmbkbt94qf82p5.apps.googleusercontent.com";
const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const SESSION_CHECK_TIMEOUT_MS = 5000;

const parseStoredUser = (raw) => {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    GoogleSignin.configure({
      webClientId: WEB_CLIENT_ID,
    });
    checkSavedUser();
  }, []);

  const clearStoredSession = async () => {
    await AsyncStorage.multiRemove(["auth_token", "user_data"]);
    setUser(null);
  };

  const checkSavedUser = async () => {
    try {
      const [token, savedUserRaw] = await Promise.all([
        AsyncStorage.getItem("auth_token"),
        AsyncStorage.getItem("user_data"),
      ]);
      const cachedUser = parseStoredUser(savedUserRaw);

      if (!token) {
        if (savedUserRaw) {
          await AsyncStorage.removeItem("user_data");
        }
        return;
      }

      if (!BACKEND_URL) {
        if (cachedUser) {
          setUser(cachedUser);
        }
        return;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(
        () => controller.abort(),
        SESSION_CHECK_TIMEOUT_MS,
      );

      let response;
      try {
        response = await fetch(`${BACKEND_URL}/api/auth/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (response.ok) {
        const data = await response.json();
        await AsyncStorage.setItem("user_data", JSON.stringify(data.user));
        setUser(data.user);
      } else if (response.status === 401 || response.status === 404) {
        await clearStoredSession();
      } else if (cachedUser) {
        setUser(cachedUser);
      }
    } catch (e) {
      console.log("Error verifying saved user:", e);
      const cachedUser = parseStoredUser(
        await AsyncStorage.getItem("user_data").catch(() => null),
      );
      if (cachedUser) {
        setUser(cachedUser);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!BACKEND_URL) {
      Alert.alert(
        "Configuration Error",
        "EXPO_PUBLIC_BACKEND_URL is not configured.",
      );
      return;
    }

    try {
      setLoading(true);
      await GoogleSignin.hasPlayServices();

      const signInResult = await GoogleSignin.signIn();
      if (isCancelledResponse(signInResult)) {
        return;
      }
      if (!isSuccessResponse(signInResult)) {
        Alert.alert("Error", "Google Sign-In did not succeed");
        return;
      }

      const idToken = signInResult.data?.idToken;
      if (!idToken) {
        Alert.alert("Error", "Could not get ID Token from Google");
        return;
      }

      const response = await fetch(`${BACKEND_URL}/api/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Backend login failed");
      }

      await AsyncStorage.setItem("auth_token", data.token);
      await AsyncStorage.setItem("user_data", JSON.stringify(data.user));
      setUser(data.user);
    } catch (error) {
      if (isErrorWithCode(error)) {
        if (error.code === statusCodes.SIGN_IN_CANCELLED) {
          console.log("User cancelled login");
        } else if (error.code === statusCodes.IN_PROGRESS) {
          console.log("Sign in already in progress");
        } else if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          Alert.alert("Error", "Google Play Services not available");
        } else {
          Alert.alert("Login Error", error.message || "Something went wrong");
        }
      } else {
        Alert.alert("Login Error", error.message || "Something went wrong");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      setLoading(true);
      try {
        await GoogleSignin.signOut();
      } finally {
        await clearStoredSession();
      }
    } catch (error) {
      Alert.alert("Error", "Failed to sign out");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {loading ? (
        <ActivityIndicator size="large" color="#2563eb" />
      ) : user ? (
        <View style={styles.card}>
          {user.avatar ? (
            <Image source={{ uri: user.avatar }} style={styles.avatar} />
          ) : null}
          <Text style={styles.title}>Welcome, {user.name}!</Text>
          <Text style={styles.email}>{user.email}</Text>

          <TouchableOpacity style={styles.logoutBtn} onPress={handleSignOut}>
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.email}>Sign in with your Google account</Text>
          <GoogleSigninButton
            size={GoogleSigninButton.Size.Wide}
            color={GoogleSigninButton.Color.Dark}
            onPress={handleGoogleSignIn}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f1f5f9",
    padding: 20,
  },
  card: {
    width: "100%",
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 24,
    alignItems: "center",
    elevation: 4,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#0f172a",
    marginBottom: 6,
  },
  email: {
    fontSize: 14,
    color: "#64748b",
    marginBottom: 20,
  },
  logoutBtn: {
    backgroundColor: "#dc2626",
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 8,
  },
  logoutText: {
    color: "#ffffff",
    fontWeight: "bold",
    fontSize: 15,
  },
});
