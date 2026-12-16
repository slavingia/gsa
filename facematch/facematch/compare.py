from .images import decode


def quality(picture, face):
    area = picture.width * picture.height
    share = None
    if face is not None:
        share = round(face.box[2] * face.box[3] / area, 4) if area else None
    return {
        "format": picture.format,
        "width": picture.source_width,
        "height": picture.source_height,
        "face_share": share,
        "detector_confidence": None if face is None else face.confidence,
    }


def compare(reference_bytes, probe_bytes, config, model):
    reference = decode(reference_bytes, config.limits)
    probe = decode(probe_bytes, config.limits)
    reference_face = model.find(reference)
    probe_face = model.find(probe)
    score = None
    if reference_face is not None and probe_face is not None:
        score = round(float(model.score(reference_face, probe_face)), 6)
    return {
        "match": score is not None and score >= config.threshold,
        "score": score,
        "threshold": config.threshold,
        "threshold_evidence": config.threshold_evidence,
        "model": model.name,
        "model_version": model.version,
        "reference_face_found": reference_face is not None,
        "probe_face_found": probe_face is not None,
        "quality": {
            "reference": quality(reference, reference_face),
            "probe": quality(probe, probe_face),
        },
    }
