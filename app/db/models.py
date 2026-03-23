import datetime
from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from app.db.database import Base

class Ticket(Base):
    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), index=True)
    description = Column(Text, nullable=True) # Full feature requirement text
    status = Column(String(50), default="Open") # Open, In Progress, Done
    deadline = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)
    last_update_comment = Column(String(500), nullable=True)

    # Relationships
    testplans = relationship("TestPlan", back_populates="ticket", cascade="all, delete-orphan")
    checklists = relationship("ChecklistItem", back_populates="ticket", cascade="all, delete-orphan")
    testcases = relationship("TestCase", back_populates="ticket", cascade="all, delete-orphan")

class TestPlan(Base):
    __tablename__ = "testplans"
    
    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(Integer, ForeignKey("tickets.id"))
    content = Column(Text) # LLM generated Output (Markdown)
    comment = Column(String(500), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)
    
    ticket = relationship("Ticket", back_populates="testplans")

class ChecklistItem(Base):
    __tablename__ = "checklist_items"

    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(Integer, ForeignKey("tickets.id"))
    content = Column(String(500))
    timeline = Column(String(100), nullable=True)
    comment = Column(String(500), nullable=True)
    is_done = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    ticket = relationship("Ticket", back_populates="checklists")

class TestCase(Base):
    __tablename__ = "testcases"

    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(Integer, ForeignKey("tickets.id"))
    test_type = Column(String(50)) # BDD, Ad-hoc, Edge Case
    title = Column(String(255))
    precondition = Column(Text, nullable=True)
    steps = Column(Text)
    expected_result = Column(Text)
    comment = Column(String(500), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    ticket = relationship("Ticket", back_populates="testcases")
