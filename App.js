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

  const checkSavedUser = async () => {
    try {
      const savedUserRaw = await AsyncStorage.getItem("user_data");
      const cachedUser = parseStoredUser(savedUserRaw);
      if (cachedUser) {
        setUser(cachedUser);
      }
    } catch (e) {
      console.log("Error reading saved user:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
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

      const googleUser = signInResult.data?.user;
      const idToken = signInResult.data?.idToken;
      if (!googleUser || !idToken) {
        Alert.alert("Error", "Could not get user info or ID Token from Google");
        return;
      }

      const loggedInUser = {
        id: googleUser.id,
        name: googleUser.name || googleUser.givenName || googleUser.email,
        email: googleUser.email,
        avatar: googleUser.photo || "",
      };

      await AsyncStorage.setItem("user_data", JSON.stringify(loggedInUser));
      setUser(loggedInUser);
      Alert.alert("Success", "User logged in successfully!");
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
        await AsyncStorage.multiRemove(["auth_token", "user_data"]);
        setUser(null);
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
          <Text style={styles.successBadge}>Login Successful</Text>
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
  successBadge: {
    backgroundColor: "#dcfce7",
    color: "#166534",
    fontSize: 13,
    fontWeight: "bold",
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 999,
    marginBottom: 10,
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
