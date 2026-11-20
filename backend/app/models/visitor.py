from ..extensions import db
from datetime import datetime
import uuid


class OrganizationVisitor(db.Model):
    """
    Visitor master data - stores basic visitor information.
    Each visitor can have multiple visit records in VisitorHistoryDetails.
    """
    __tablename__ = "visitors"

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    organization_id = db.Column(db.String(36), db.ForeignKey('organizations.id'), nullable=False, index=True)
    
    # Visitor basic information
    name = db.Column(db.String(255), nullable=False)
    email = db.Column(db.String(255), nullable=True, index=True)
    phone = db.Column(db.String(20), nullable=False, index=True)
    gender = db.Column(db.String(50), nullable=True)  # Male, Female, Other, Prefer not to say
    
    # Relationships
    organization = db.relationship('Organization', backref='visitors')
    visit_history = db.relationship('VisitorHistoryDetails', backref='visitor', cascade='all, delete-orphan')
    movement_logs = db.relationship('VisitorMovementLog', backref='visitor', cascade='all, delete-orphan')
    
    # Audit timestamps
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Methods to work with unified Image table
    def get_images(self):
        """Get all images associated with this visitor"""
        from .image import Image
        return Image.query.filter_by(
            entity_type='visitor',
            entity_id=self.id,
            organization_id=self.organization_id,
            deleted=False
        ).all()
    
    def get_primary_image(self):
        """Get the primary/main photo of this visitor"""
        from .image import Image
        return Image.query.filter_by(
            entity_type='visitor',
            entity_id=self.id,
            organization_id=self.organization_id,
            primary=True,
            deleted=False,
            is_active=True
        ).first()

    def __repr__(self):
        return f"<OrganizationVisitor {self.name} - {self.phone} at {self.organization_id}>"


class VisitorHistoryDetails(db.Model):
    """
    Visitor visit history - stores details of each visit.
    Each visitor can have multiple visits tracked here.
    """
    __tablename__ = "visitor_history_details"

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    visitor_id = db.Column(db.String(36), db.ForeignKey('visitors.id'), nullable=False, index=True)
    organization_id = db.Column(db.String(36), db.ForeignKey('organizations.id'), nullable=False, index=True)
    
    # Visit details
    visitor_type = db.Column(db.String(50), nullable=False, default='guest')  # guest, contractor, vendor, etc
    host_name = db.Column(db.String(255), nullable=True)
    host_number = db.Column(db.String(20), nullable=True)
    purpose_of_visit = db.Column(db.String(500), nullable=False)
    
    # Location references - replacing hardcoded floor/tower strings
    allowed_location_id = db.Column(db.String(36), db.ForeignKey('locations.id'), nullable=False, index=True)
    
    # Legacy fields - keep for backward compatibility during transition (nullable for migration)
    allowed_floor = db.Column(db.String(100), nullable=True)
    allowed_tower = db.Column(db.String(100), nullable=True)
    
    # Duration
    from_date = db.Column(db.Date, nullable=False)
    to_date = db.Column(db.Date, nullable=True)
    
    # Check-in/Check-out tracking
    check_in_time = db.Column(db.DateTime, nullable=True)
    check_out_time = db.Column(db.DateTime, nullable=True)
    is_checked_in = db.Column(db.Boolean, default=False)

    # Pre-registration & Pass Code
    pass_code = db.Column(db.String(32), nullable=True, index=True)
    qr_code_data = db.Column(db.Text, nullable=True)
    host_employee_id = db.Column(db.String(36), db.ForeignKey('employees.id'), nullable=True, index=True)
    is_pre_registered = db.Column(db.Boolean, nullable=False, default=False)
    expected_arrival_time = db.Column(db.Time, nullable=True)
    
    # Current location tracking (can be different from allowed location)
    current_location_id = db.Column(db.String(36), db.ForeignKey('locations.id'), nullable=True, index=True)
    current_floor = db.Column(db.String(100), nullable=True)  # Keep for legacy/free-text tracking
    
    # Audit
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    organization = db.relationship('Organization', backref='visitor_history')
    allowed_location = db.relationship('Location', foreign_keys=[allowed_location_id], backref='allowed_visitors')
    current_location = db.relationship('Location', foreign_keys=[current_location_id], backref='current_visitors')
    host_employee = db.relationship('Employee', foreign_keys=[host_employee_id], backref='hosted_visits')

    def to_dict(self):
        return {
            "id": self.id,
            "visitor_id": self.visitor_id,
            "organization_id": self.organization_id,
            "visitor_type": self.visitor_type,
            "host_name": self.host_name,
            "host_number": self.host_number,
            "host_employee_id": self.host_employee_id,
            "purpose_of_visit": self.purpose_of_visit,
            "allowed_location_id": self.allowed_location_id,
            "allowed_floor": self.allowed_floor,
            "allowed_tower": self.allowed_tower,
            "from_date": self.from_date.isoformat() if self.from_date else None,
            "to_date": self.to_date.isoformat() if self.to_date else None,
            "check_in_time": self.check_in_time.isoformat() if self.check_in_time else None,
            "check_out_time": self.check_out_time.isoformat() if self.check_out_time else None,
            "is_checked_in": self.is_checked_in,
            "is_pre_registered": self.is_pre_registered,
            "pass_code": self.pass_code,
            "qr_code_data": self.qr_code_data,
            "expected_arrival_time": self.expected_arrival_time.isoformat() if self.expected_arrival_time else None,
            "visitor": {
                "id": self.visitor.id,
                "name": self.visitor.name,
                "phone": self.visitor.phone,
                "email": self.visitor.email,
                "gender": self.visitor.gender,
            } if self.visitor else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }

    def __repr__(self):
        return f"<VisitorHistoryDetails {self.visitor_id} - {self.purpose_of_visit}>"


class VisitorMovementLog(db.Model):
    """
    Tracks visitor movement between floors.
    """
    __tablename__ = "visitor_movement_logs"

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    visitor_id = db.Column(db.String(36), db.ForeignKey('visitors.id'), nullable=False, index=True)
    
    # Floor information
    tower = db.Column(db.String(100), nullable=True)
    floor = db.Column(db.String(100), nullable=False)
    status = db.Column(db.String(20), nullable=True, index=True)  # authorised | unauthorised | unknown
    entry_time = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    exit_time = db.Column(db.DateTime, nullable=True)
    
    # Audit
    created_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)

    def __repr__(self):
        return f"<VisitorMovementLog {self.visitor_id} -> {self.floor}>"