from django.contrib.postgres.fields import ArrayField
from django.db import models


class Organization(models.Model):
    id = models.UUIDField(primary_key=True)
    name = models.TextField()
    created_at = models.DateTimeField()

    class Meta:
        managed = False
        db_table = "organizations"


class User(models.Model):
    id = models.UUIDField(primary_key=True)
    email = models.TextField(unique=True)
    full_name = models.TextField()
    role = models.TextField()
    organization = models.ForeignKey(
        Organization,
        on_delete=models.DO_NOTHING,
        null=True,
        db_column="organization_id",
        related_name="users",
    )
    created_at = models.DateTimeField()

    class Meta:
        managed = False
        db_table = "users"


class TalentProfile(models.Model):
    id = models.UUIDField(primary_key=True)
    user = models.OneToOneField(
        User,
        on_delete=models.DO_NOTHING,
        db_column="user_id",
        related_name="talent_profile",
    )
    skills = ArrayField(models.TextField(), default=list)
    hourly_rate = models.DecimalField(max_digits=10, decimal_places=2)
    is_available = models.BooleanField(default=True)
    updated_at = models.DateTimeField()

    class Meta:
        managed = False
        db_table = "talent_profiles"


class PilotRequest(models.Model):
    id = models.UUIDField(primary_key=True)
    organization = models.ForeignKey(
        Organization,
        on_delete=models.DO_NOTHING,
        db_column="organization_id",
        related_name="pilot_requests",
    )
    created_by = models.ForeignKey(
        User,
        on_delete=models.DO_NOTHING,
        db_column="created_by_id",
        related_name="created_pilot_requests",
    )
    title = models.TextField()
    description = models.TextField()
    required_skills = ArrayField(models.TextField(), default=list)
    budget_hours = models.IntegerField()
    status = models.TextField()
    curation_deadline_at = models.DateTimeField(null=True)
    created_at = models.DateTimeField()
    updated_at = models.DateTimeField()

    class Meta:
        managed = False
        db_table = "pilot_requests"
