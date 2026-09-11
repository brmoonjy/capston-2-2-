from pydantic import BaseModel
from fastapi import FastAPI, UploadFile, File
from ultralytics import YOLO

from PIL import Image
import io

import firebase_admin
from firebase_admin import credentials, firestore


app = FastAPI()

class SensorData(BaseModel):
    ph: float
    ammonia: float

@app.post("/sensor")
def receive_sensor(data: SensorData):

    # 받은 센서값 출력
    print("pH:", data.ph)
    print("암모니아:", data.ammonia)

    # Firestore 저장
    db.collection("riverData").add({
    "paper": paper,
    "metal": metal,
    "plastic": plastic,
    "glass": glass,
    "other": other,

    "ammonia": ammonia_value,
    "ph": ph_value,
    "location": "충북대 A",

    "timestamp": firestore.SERVER_TIMESTAMP
})

    return {
        "message": "sensor data received",
        "ph": data.ph,
        "ammonia": data.ammonia
    }


# =========================
# 1. YOLO 모델 연결
# =========================

model = YOLO("best.pt")


# =========================
# 2. Firebase 연결
# =========================

cred = credentials.Certificate(
    "smartriverdashboard-firebase-adminsdk-fbsvc-bff2aa6f8c.json"
)

firebase_admin.initialize_app(cred)

db = firestore.client()


# =========================
# 3. 서버 확인용
# =========================

@app.get("/")
def home():
    return {"message": "Server is running"}


# =========================
# 4. 사진 받기 + YOLO 탐지
# =========================

@app.post("/sensor")
def receive_sensor(data: SensorData):

    # 받은 센서값 출력
    print("pH:", data.ph)
    print("암모니아:", data.ammonia)

    # Firestore sensorData 저장
    db.collection("sensorData").add({
        "ph": data.ph,
        "ammonia": data.ammonia,
        "location": "충북대 A",
        "timestamp": firestore.SERVER_TIMESTAMP
    })

    return {
        "message": "sensor data received",
        "ph": data.ph,
        "ammonia": data.ammonia
    }
    # -------------------------
    # 사진 읽기
    # -------------------------

    image_bytes = await file.read()

    image = Image.open(
        io.BytesIO(image_bytes)
    ).convert("RGB")


    # -------------------------
    # YOLO 탐지
    # -------------------------

    results = model.predict(
        source=image,
        verbose=False
    )


    # -------------------------
    # 클래스별 개수
    # -------------------------

    trash_count = {
        "glass": 0,
        "metal": 0,
        "other": 0,
        "paper": 0,
        "plastic": 0
    }


    for result in results:

        if result.boxes is None:
            continue

        for cls in result.boxes.cls:

            class_id = int(cls.item())

            class_name = model.names[class_id]

            if class_name in trash_count:
                trash_count[class_name] += 1

    # -------------------------
    # 클래스별 가중치
    # -------------------------

    trash_weight = {
    "paper": 1,
    "metal": 4,
    "plastic": 6,
    "other": 6,
    "glass": 10
    }


    # -------------------------
    # 쓰레기 오염 점수 계산
    # 개수 × 가중치의 합
    # -------------------------

    trash_score = sum(
    trash_count[class_name] * trash_weight[class_name]
    for class_name in trash_weight
    )


    # -------------------------
    # Firestore 저장
    # -------------------------

    db.collection("riverData").add({
    "paper": trash_count["paper"],
    "metal": trash_count["metal"],
    "plastic": trash_count["plastic"],
    "glass": trash_count["glass"],
    "other": trash_count["other"],

    "location": "충북대 A",

    "total_count": sum(trash_count.values()),
    "trash_score": trash_score,
    "timestamp": firestore.SERVER_TIMESTAMP
})

    # -------------------------
    # 결과 반환
    # -------------------------

    return {
    "filename": file.filename,
    "counts": trash_count,
    "total_count": sum(trash_count.values()),
    "trash_score": trash_score
}

    