import hmac
from typing import Any
import jwt
from django.conf import settings
from rest_framework.permissions import BasePermission
from rest_framework.request import Request


class InternalServiceOrJWTPermission(BasePermission):
    """Allow requests authenticated with X-Service-Key or a valid Bearer JWT."""

    message = "Valid X-Service-Key header or Bearer JWT is required."

    def has_permission(self, request: Request, view: Any) -> bool:
        service_key = request.headers.get("X-Service-Key")
        if service_key and hmac.compare_digest(service_key, settings.INTERNAL_SERVICE_KEY):
            return True

        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[len("Bearer ") :].strip()
            try:
                jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])
                return True
            except jwt.PyJWTError:
                return False

        return False
