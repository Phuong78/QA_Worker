import httpx
import asyncio

async def test_chat():
    url = "http://localhost:8001/api/dispatch"
    
    # 1. Test Text Analysis / Chat
    payload = {
        "content": "Phân tích rủi ro cho chức năng Thanh toán bằng thẻ tín dụng.",
        "user_id": "QA_Master_123"
    }
    
    print(f"Sending request to {url}...")
    async with httpx.AsyncClient() as client:
        response = await client.post(url, json=payload)
        print("Bot Response Status:", response.status_code)
        print("Bot Response Body:", response.json())
        print("\n⏳ Note: The task is running in the background. If you had provided a 'webhook_url', the final result would be pushed there in 10-30 seconds.")

if __name__ == "__main__":
    asyncio.run(test_chat())
