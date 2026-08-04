// Firebase SDK
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js";

import {
    getFirestore,
    collection,
    onSnapshot,
    query
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyCzjnxqE6jrVgIayQmkuBCiRA_yQ1jB1Iw",
    authDomain: "smartriverdashboard.firebaseapp.com",
    projectId: "smartriverdashboard",
    storageBucket: "smartriverdashboard.firebasestorage.app",
    messagingSenderId: "766494417291",
    appId: "1:766494417291:web:d43f8d1a405c6d6f6a0f8e"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const riverCollection = collection(db, "riverData");

export function subscribeRiverData(callback){

    const q = query(riverCollection);

    onSnapshot(q,(snapshot)=>{

        const riverData = [];

        snapshot.forEach(doc=>{

            riverData.push({
                id:doc.id,
                ...doc.data()
            });

        });

        callback(riverData);

    });

}