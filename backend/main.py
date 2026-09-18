@app.post("/detect")
async def detect(file: UploadFile = File(...)):

    # =========================
    # 사진 읽기
    # =========================

    image_bytes = await file.read()

    image = Image.open(
        io.BytesIO(image_bytes)
    ).convert("RGB")


    # =========================
    # Firebase Storage 이미지 저장
    # =========================

    image_id = str(uuid.uuid4())

    extension = "jpg"

    if file.filename and "." in file.filename:
        extension = file.filename.rsplit(".", 1)[-1].lower()

    storage_path = (
        f"detection_images/{image_id}.{extension}"
    )

    blob = bucket.blob(storage_path)

    blob.upload_from_string(
        image_bytes,
        content_type=file.content_type or "image/jpeg"
    )

    blob.make_public()

    image_url = blob.public_url


    # =========================
    # YOLO 탐지
    # =========================

    results = model.predict(
        source=image,
        verbose=False
    )


    # =========================
    # 쓰레기 종류별 개수
    # =========================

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


    # =========================
    # 쓰레기 가중치
    # =========================

    trash_weight = {
        "paper": 1,
        "metal": 4,
        "plastic": 6,
        "other": 6,
        "glass": 10
    }


    # =========================
    # 오염 점수
    # =========================

    trash_score = sum(
        trash_count[class_name]
        * trash_weight[class_name]
        for class_name in trash_weight
    )


    # =========================
    # 전체 쓰레기 개수
    # =========================

    total_count = sum(
        trash_count.values()
    )


    # =========================
    # Firestore 저장
    # =========================

    document_reference = (
        db.collection("riverData")
        .document()
    )

    document_reference.set({

        "paper":
            trash_count["paper"],

        "metal":
            trash_count["metal"],

        "plastic":
            trash_count["plastic"],

        "glass":
            trash_count["glass"],

        "other":
            trash_count["other"],

        "location":
            "충북대 A",

        "total_count":
            total_count,

        "trash_score":
            trash_score,

        # 이미지 정보
        "imageUrl":
            image_url,

        "imagePath":
            storage_path,

        "timestamp":
            firestore.SERVER_TIMESTAMP
    })


    # =========================
    # 결과 반환
    # =========================

    return {

        "id":
            document_reference.id,

        "filename":
            file.filename,

        "counts":
            trash_count,

        "total_count":
            total_count,

        "trash_score":
            trash_score,

        "imageUrl":
            image_url
    }