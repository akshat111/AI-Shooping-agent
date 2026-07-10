import os
import requests
import json
from datetime import datetime

import os
from dotenv import load_dotenv

load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
TAVILY_API_KEY = os.getenv("TAVILY_API_KEY", "")

def check_groq():
    print("Checking Groq API...")
    url = "https://api.groq.com/openai/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json"
    }
    data = {
        "model": "llama3-8b-8192",
        "messages": [{"role": "user", "content": "Hello"}],
        "max_tokens": 10
    }
    response = requests.post(url, headers=headers, json=data)
    
    print(f"Status Code: {response.status_code}")
    
    # Print rate limit headers
    rate_limit_headers = {k: v for k, v in response.headers.items() if 'ratelimit' in k.lower()}
    if rate_limit_headers:
        for k, v in rate_limit_headers.items():
            print(f"{k}: {v}")
    else:
        print("No rate limit headers found.")
        
    # Also check if it's a 429
    if response.status_code == 429:
        try:
            error_data = response.json()
            print("Error message:", error_data.get('error', {}).get('message'))
        except:
            print(response.text[:200])
            
def check_tavily():
    print("\nChecking Tavily API...")
    url = "https://api.tavily.com/search"
    headers = {
        "Content-Type": "application/json"
    }
    data = {
        "api_key": TAVILY_API_KEY,
        "query": "Hello"
    }
    response = requests.post(url, headers=headers, json=data)
    
    print(f"Status Code: {response.status_code}")
    
    # Print rate limit headers
    rate_limit_headers = {k: v for k, v in response.headers.items() if 'ratelimit' in k.lower()}
    if rate_limit_headers:
        for k, v in rate_limit_headers.items():
            print(f"{k}: {v}")
    else:
        print("No rate limit headers found.")
        if response.status_code != 200:
            print("Response:", response.text[:200])

if __name__ == "__main__":
    check_groq()
    check_tavily()
