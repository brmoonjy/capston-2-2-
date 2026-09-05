// ========================================
// Firebase SDK
// ========================================

import { initializeApp }
from "https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js";

import {
    getFirestore,
    collection,
    onSnapshot,
    query
}
from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";


// ========================================
// Firebase 설정
// ========================================

const firebaseConfig = {
    apiKey: "AIzaSyCzjnxqE6jrVgIayQmkuBCiRA_yQ1jB1Iw",
    authDomain: "smartriverdashboard.firebaseapp.com",
    projectId: "smartriverdashboard",
    storageBucket: "smartriverdashboard.firebasestorage.app",
    messagingSenderId: "766494417291",
    appId: "1:766494417291:web:d43f8d1a405c6d6f6a0f8e"
};


// ========================================
// Firebase 초기화
// ========================================

const app = initializeApp(firebaseConfig);

const db = getFirestore(app);


// ========================================
// Firestore riverData 컬렉션
// ========================================

const riverCollection = collection(
    db,
    "riverData"
);

const sensorCollection = collection(db, "sensorData");


// ========================================
// riverData 실시간 구독
// ========================================

export function subscribeRiverData(callback) {

    const q = query(riverCollection);

    const unsubscribe = onSnapshot(
        q,

        (snapshot) => {

            const dataList = [];

            snapshot.forEach((doc) => {

                dataList.push({
                    id: doc.id,
                    ...doc.data()
                });

            });

            console.log(
                "Firestore riverData:",
                dataList
            );

            callback(dataList);
        },

        (error) => {

            console.error(
                "Firestore 데이터 읽기 오류:",
                error
            );

        }
    );

    return unsubscribe;
}

export function subscribeSensorData(callback) {

    const q = query(sensorCollection);

    const unsubscribe = onSnapshot(
        q,

        (snapshot) => {

            const dataList = [];

            snapshot.forEach((doc) => {

                dataList.push({
                    id: doc.id,
                    ...doc.data()
                });

            });

            console.log(
                "Firestore sensorData:",
                dataList
            );

            callback(dataList);
        },

        (error) => {

            console.error(
                "Firestore sensorData 읽기 오류:",
                error
            );

        }
    );

    return unsubscribe;
}