import pytest
import pytest_asyncio
from uuid import uuid4
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from backend.main import app
from backend.core.database import Base, get_db
from sqlalchemy import select
from backend.models.models import User, FamilyProfile
from backend.core.security import get_password_hash, create_access_token

# Use a test SQLite database for running pytest
TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"

engine = create_async_engine(TEST_DATABASE_URL, echo=False)
TestingSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False
)

@pytest_asyncio.fixture(scope="function", autouse=True)
async def db_session():
    # Create the database schema in-memory
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        
    async with TestingSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()
            
    # Tear down
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)

@pytest_asyncio.fixture(scope="function")
async def client(db_session):
    # Override get_db dependency
    async def override_get_db():
        yield db_session
        
    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()

@pytest_asyncio.fixture(scope="function")
async def test_user_token(db_session):
    user_id = uuid4()
    user = User(
        id=user_id,
        name="Test User",
        email="test@shoppingagent.com",
        hashed_password=get_password_hash("testpassword"),
        plan="free"
    )
    db_session.add(user)
    
    profile_id = uuid4()
    profile = FamilyProfile(
        id=profile_id,
        user_id=user_id,
        name="Test Profile",
        avatar_emoji="👨",
        preferences={}
    )
    db_session.add(profile)
    await db_session.commit()
    
    token = create_access_token(user_id)
    return token, profile_id

@pytest.mark.asyncio
async def test_health_check(client):
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"

@pytest.mark.asyncio
async def test_wishlist_crud(client, test_user_token):
    token, profile_id = test_user_token
    headers = {"Authorization": f"Bearer {token}"}
    
    # 1. Create Wishlist Item
    wishlist_payload = {
        "product_name": "Sony WH-1000XM4",
        "product_url": "https://amazon.in/sony",
        "target_price": 18000,
        "category": "headphones"
    }
    response = await client.post(
        f"/api/v1/wishlist?profile_id={profile_id}",
        json=wishlist_payload,
        headers=headers
    )
    assert response.status_code == 201
    data = response.json()
    assert data["product_name"] == "Sony WH-1000XM4"
    assert data["status"] == "monitoring"
    item_id = data["id"]
    
    # 2. List Wishlist Items
    response = await client.get(
        f"/api/v1/wishlist?profile_id={profile_id}",
        headers=headers
    )
    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["id"] == item_id
    
    # 3. Update Wishlist Item
    update_payload = {
        "target_price": 17000,
        "status": "triggered"
    }
    response = await client.patch(
        f"/api/v1/wishlist/{item_id}",
        json=update_payload,
        headers=headers
    )
    assert response.status_code == 200
    assert response.json()["target_price"] == 17000
    assert response.json()["status"] == "triggered"
    
    # 4. Delete Wishlist Item
    response = await client.delete(
        f"/api/v1/wishlist/{item_id}",
        headers=headers
    )
    assert response.status_code == 204
    
    # Verify deletion
    response = await client.get(
        f"/api/v1/wishlist?profile_id={profile_id}",
        headers=headers
    )
    assert len(response.json()) == 0

@pytest.mark.asyncio
async def test_notifications_api(client, db_session, test_user_token):
    token, profile_id = test_user_token
    headers = {"Authorization": f"Bearer {token}"}
    
    # Seed a notification directly in the DB
    from backend.models.models import Notification
    from backend.models.models import User
    
    # Get user uuid
    stmt = select(User).where(User.email == "test@shoppingagent.com")
    res = await db_session.execute(stmt)
    user = res.scalars().first()
    
    notification_id = uuid4()
    notification = Notification(
        id=notification_id,
        user_id=user.id,
        profile_id=profile_id,
        title="Alert Test",
        message="Your item dropped in price!",
        is_read=False
    )
    db_session.add(notification)
    await db_session.commit()
    
    # 1. Fetch notifications
    response = await client.get("/api/v1/notifications", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 1
    assert data[0]["id"] == str(notification_id)
    assert data[0]["is_read"] is False
    
    # 2. Mark as read
    response = await client.patch(f"/api/v1/notifications/{notification_id}/read", headers=headers)
    assert response.status_code == 200
    assert response.json()["is_read"] is True
    
    # 3. Read all notifications
    response = await client.post("/api/v1/notifications/read-all", headers=headers)
    assert response.status_code == 200
    
    # 4. Delete notification
    response = await client.delete(f"/api/v1/notifications/{notification_id}", headers=headers)
    assert response.status_code == 204
