import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyCL7wWam3zEiWo835zsbTSalvCFjrL2HMg",
    authDomain: "youutube-20e41.firebaseapp.com",
    projectId: "youutube-20e41",
    storageBucket: "youutube-20e41.firebasestorage.app",
    messagingSenderId: "1050891189640",
    appId: "1:1050891189640:web:3806cb51d96ce3414bce3d"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

export { auth, provider }