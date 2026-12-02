from datetime import timedelta
from uuid import UUID
from django.utils import timezone
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from core.authentication import InternalServiceOrJWTPermission
from core.models import PilotRequest, TalentProfile
from core.scoring import TalentCandidate, rank_candidates


class HealthView(APIView):
    permission_classes = []

    def get(self, request: Request) -> Response:
        return Response(
            {
                "status": "ok",
                "service": "pilotpulse-matching",
                "timestamp": timezone.now().isoformat(),
            },
            status=status.HTTP_200_OK,
        )


class PilotScoreView(APIView):
    permission_classes = [InternalServiceOrJWTPermission]

    def post(self, request: Request, pilot_id: UUID) -> Response:
        try:
            pilot = PilotRequest.objects.only(
                "id", "title", "required_skills", "status"
            ).get(id=pilot_id)
        except PilotRequest.DoesNotExist:
            return Response(
                {"error": {"code": "NOT_FOUND", "message": "Pilot request not found"}},
                status=status.HTTP_404_NOT_FOUND,
            )

        profiles = (
            TalentProfile.objects.select_related("user")
            .only(
                "id",
                "skills",
                "hourly_rate",
                "is_available",
                "user__id",
                "user__full_name",
            )
            .filter(is_available=True)
        )

        candidates = [
            TalentCandidate(
                talent_profile_id=str(profile.id),
                user_id=str(profile.user_id),
                full_name=profile.user.full_name,
                skills=tuple(profile.skills or []),
                hourly_rate=float(profile.hourly_rate),
                is_available=profile.is_available,
            )
            for profile in profiles
        ]

        ranked = rank_candidates(pilot.required_skills or [], candidates)

        return Response(
            {
                "pilotId": str(pilot.id),
                "pilotTitle": pilot.title,
                "requiredSkills": pilot.required_skills,
                "candidates": [
                    {
                        "talentProfileId": item.talent_profile_id,
                        "userId": item.user_id,
                        "fullName": item.full_name,
                        "matchScore": item.match_score,
                        "matchedSkills": item.matched_skills,
                        "hourlyRate": item.hourly_rate,
                    }
                    for item in ranked
                ],
            },
            status=status.HTTP_200_OK,
        )


class PilotSlaAlertsView(APIView):
    permission_classes = [InternalServiceOrJWTPermission]

    def get(self, request: Request) -> Response:
        now = timezone.now()
        warning_cutoff = now + timedelta(hours=12)

        pilots = (
            PilotRequest.objects.only(
                "id",
                "organization_id",
                "title",
                "status",
                "curation_deadline_at",
            )
            .filter(
                status="CURATING",
                curation_deadline_at__isnull=False,
                curation_deadline_at__lte=warning_cutoff,
            )
            .order_by("curation_deadline_at")
        )

        alerts = []
        for pilot in pilots:
            deadline = pilot.curation_deadline_at
            assert deadline is not None
            remaining_hours = round((deadline - now).total_seconds() / 3600, 2)
            alerts.append(
                {
                    "pilotId": str(pilot.id),
                    "organizationId": str(pilot.organization_id),
                    "title": pilot.title,
                    "curationDeadlineAt": deadline.isoformat(),
                    "remainingHours": remaining_hours,
                    "severity": "BREACHED" if remaining_hours <= 0 else "AT_RISK",
                }
            )

        return Response(
            {
                "checkedAt": now.isoformat(),
                "thresholdHours": 12,
                "alerts": alerts,
            },
            status=status.HTTP_200_OK,
        )
