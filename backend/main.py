from pydantic import BaseModel
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.staticfiles import StaticFiles
from ultralytics import YOLO

from PIL import Image
import io
import uuid

import firebase_admin
from firebase_admin import credentials, firestore

import os
from datetime import datetime

import cv2


# =========================================================
# 1. FastAPI 서버 생성
# =========================================================

app = FastAPI()

os.makedirs("uploads", exist_ok=True)

app.mount(
    "/uploads",
    StaticFiles(directory="uploads"),
    name="uploads"
)

# =========================================================
# 2. 센서 데이터 형식
# =========================================================

class SensorData(BaseModel):
    ph: float
    ammonia: float


# =========================================================
# 3. YOLO 모델 연결
# =========================================================

model = YOLO("best.pt")


# =========================================================
# 4. Firebase 연결
# =========================================================

cred = credentials.Certificate(
    "smartriverdashboard-firebase-adminsdk-fbsvc-bff2aa6f8c.json"
)

firebase_admin.initialize_app(cred)

db = firestore.client()


# =========================================================
# 5. 서버 확인
# =========================================================

@app.get("/")
def home():

    return {
        "message": "Server is running"
    }


# =========================================================
# 6. 센서 데이터만 받기
# 별도 센서 테스트용
# =========================================================

@app.post("/sensor")
def receive_sensor(data: SensorData):

    print("=================================")
    print("센서 데이터 수신")
    print("pH:", data.ph)
    print("암모니아:", data.ammonia)
    print("=================================")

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


# =========================================================
# 7. 이미지 + 센서값 받기 + YOLO 탐지
# =========================================================

@app.post("/detect")
async def detect(
    file: UploadFile = File(...),
    ph: float = Form(...),
    ammonia: float = Form(...)
):

    # -----------------------------------------------------
    # 7-1. 데이터 수신 확인
    # -----------------------------------------------------

    print("=================================")
    print("새 통합 데이터 수신")
    print("파일:", file.filename)
    print("pH:", ph)
    print("암모니아:", ammonia)
    print("=================================")


    # -----------------------------------------------------
    # 7-2. 이미지 읽기
    # -----------------------------------------------------

    image_bytes = await file.read()

    image = Image.open(
        io.BytesIO(image_bytes)
    ).convert("RGB")


    # -----------------------------------------------------
    # 7-3. 이미지 ID 생성
    # -----------------------------------------------------

    image_id = str(uuid.uuid4())


    # -----------------------------------------------------
    # 7-4. YOLO 탐지
    # -----------------------------------------------------

    results = model.predict(
        source=image,
        verbose=False
    )


    # -----------------------------------------------------
    # 7-5. YOLO 탐지 결과 이미지 생성
    # 바운딩 박스 + 클래스명 + 신뢰도 표시
    # -----------------------------------------------------

    result_image = results[0].plot()


    # -----------------------------------------------------
    # 7-6. YOLO 결과 이미지 로컬 저장
    # -----------------------------------------------------

    saved_filename = f"{image_id}.jpg"

    local_path = os.path.join(
        "uploads",
        saved_filename
    )

    save_success = cv2.imwrite(
        local_path,
        result_image
    )

    if not save_success:
        raise RuntimeError(
            f"YOLO 결과 이미지 저장 실패: {local_path}"
        )

    print(
        f"YOLO 결과 이미지 저장 완료: {local_path}"
    )


    # -----------------------------------------------------
    # 7-7. 브라우저에서 접근할 이미지 URL
    # -----------------------------------------------------

    image_url = (
        f"http://10.46.115.249:8000"
        f"/uploads/{saved_filename}"
    )

    print("이미지 URL:", image_url)


    # -----------------------------------------------------
    # 7-8. 쓰레기 종류별 개수 초기화
    # -----------------------------------------------------

    trash_count = {
        "glass": 0,
        "metal": 0,
        "other": 0,
        "paper": 0,
        "plastic": 0
    }

    

    # -----------------------------------------------------
    # 7-9. YOLO 탐지 결과 계산
    # -----------------------------------------------------

    for result in results:

        if result.boxes is None:
            continue

        for cls in result.boxes.cls:

            class_id = int(cls.item())

            class_name = model.names[class_id]

            if class_name in trash_count:

                trash_count[class_name] += 1


    # -----------------------------------------------------
    # 7-10. 쓰레기 종류별 가중치
    # -----------------------------------------------------

    trash_weight = {
        "paper": 1,
        "metal": 4,
        "plastic": 6,
        "other": 6,
        "glass": 10
    }


    # -----------------------------------------------------
    # 7-11. 쓰레기 점수 계산
    # -----------------------------------------------------

    trash_score = sum(
        trash_count[class_name]
        * trash_weight[class_name]

        for class_name in trash_weight
    )


    # -----------------------------------------------------
    # 7-12. 전체 탐지 개수
    # -----------------------------------------------------

    total_count = sum(
        trash_count.values()
    )


    # -----------------------------------------------------
    # 7-13. Firestore 문서 생성
    # -----------------------------------------------------

    document_reference = (
        db
        .collection("riverData")
        .document()
    )


    # -----------------------------------------------------
    # 7-14. Firestore 통합 데이터 저장
    # -----------------------------------------------------

    document_reference.set({

        # 센서 데이터
        "ph": ph,
        "ammonia": ammonia,


        # YOLO 탐지 결과
        "paper": trash_count["paper"],
        "metal": trash_count["metal"],
        "plastic": trash_count["plastic"],
        "glass": trash_count["glass"],
        "other": trash_count["other"],


        # 위치
        "location": "충북대 A",


        # 전체 탐지 개수
        "total_count": total_count,


        # 쓰레기 점수
        "trash_score": trash_score,


        # 이미지 URL
        "imageUrl": image_url,


        # 로컬 이미지 경로
        "imagePath": local_path,


        # 측정 시간
        "timestamp": firestore.SERVER_TIMESTAMP
    })


    # -----------------------------------------------------
    # 7-15. 서버 콘솔 출력
    # -----------------------------------------------------

    print("=================================")
    print("통합 탐지 완료")

    print("문서 ID:", document_reference.id)

    print("파일:", file.filename)

    print("pH:", ph)
    print("암모니아:", ammonia)

    print("탐지 결과:", trash_count)

    print("전체 개수:", total_count)

    print("쓰레기 점수:", trash_score)

    print("이미지 경로:", local_path)

    print("이미지 URL:", image_url)

    print("=================================")


    # -----------------------------------------------------
    # 7-16. Raspberry Pi에 결과 반환
    # -----------------------------------------------------

    return {
        "id": document_reference.id,

        "filename": file.filename,

        "ph": ph,
        "ammonia": ammonia,

        "counts": trash_count,

        "total_count": total_count,

        "trash_score": trash_score,

        "imageUrl": image_url,

        "imagePath": local_path
    }