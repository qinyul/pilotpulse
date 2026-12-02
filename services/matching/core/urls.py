from django.urls import path
from core.views import HealthView, PilotScoreView, PilotSlaAlertsView

urlpatterns = [
    path("health", HealthView.as_view(), name="internal-health"),
    path("pilots/<uuid:pilot_id>/score", PilotScoreView.as_view(), name="pilot-score"),
    path("pilots/sla-alerts", PilotSlaAlertsView.as_view(), name="pilot-sla-alerts"),
]
