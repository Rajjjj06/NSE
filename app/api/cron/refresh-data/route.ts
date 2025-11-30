import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';

// Helper functions for session management (same as nse-bulk-deals route)
function getCookies(setCookieHeaders: string[]): string {
  const cookies: string[] = [];
  setCookieHeaders.forEach(cookieStr => {
    const match = cookieStr.match(/^([^=;]+)=([^;]+)/);
    if (match) {
      cookies.push(`${match[1]}=${match[2]}`);
    }
  });
  return cookies.join('; ');
}

function mergeCookies(existing: string, newCookies: string[]): string {
  const cookieMap = new Map();
  if (existing) {
    existing.split('; ').forEach(c => {
      const [key, ...value] = c.split('=');
      if (key) cookieMap.set(key, value.join('='));
    });
  }
  newCookies.forEach(c => {
    const [key, ...value] = c.split('=');
    if (key) cookieMap.set(key, value.join('='));
  });
  return Array.from(cookieMap.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
}

// This endpoint will be called by a cron job at 12 PM IST daily (6:30 AM UTC)
export async function GET(request: NextRequest) {
  try {
    // Verify cron secret to prevent unauthorized access
    const authHeader = request.headers.get('authorization');
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Step 1: Visit the main NSE page to establish a session
    const sessionResponse = await fetch('https://www.nseindia.com', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': 'https://www.google.com/',
      },
      redirect: 'manual'
    });

    const setCookies = sessionResponse.headers.getSetCookie();
    let cookies = getCookies(setCookies);

    // Step 2: Visit the market data page
    const marketDataResponse = await fetch('https://www.nseindia.com/market-data', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cookie': cookies,
        'Referer': 'https://www.nseindia.com/',
      },
      redirect: 'manual'
    });

    const marketDataCookies = marketDataResponse.headers.getSetCookie();
    if (marketDataCookies && marketDataCookies.length > 0) {
      cookies = mergeCookies(cookies, marketDataCookies.map(c => {
        const match = c.match(/^([^=;]+)=([^;]+)/);
        return match ? `${match[1]}=${match[2]}` : '';
      }).filter(Boolean));
    }

    // Step 3: Fetch from the NSE API endpoint
    const response = await fetch('https://www.nseindia.com/api/snapshot-capital-market-largedeal', {
      headers: {
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': 'https://www.nseindia.com/market-data/bulk-deals',
        'Origin': 'https://www.nseindia.com',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Connection': 'keep-alive',
        'Cookie': cookies
      },
      cache: 'no-store'
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch data: ${response.status}`);
    }

    const data = await response.json();

    // Store in MongoDB for caching
    try {
      const db = await getDatabase();
      const collection = db.collection('bulkDealsCache');
      await collection.updateOne(
        { type: 'latest' },
        { 
          $set: { 
            data,
            updatedAt: new Date(),
          } 
        },
        { upsert: true }
      );
    } catch (dbError) {
      console.error('Error caching data in MongoDB:', dbError);
      // Continue even if caching fails
    }

    return NextResponse.json({
      success: true,
      message: 'Data refreshed and cached successfully',
      timestamp: new Date().toISOString(),
      recordCount: data.BULK_DEALS_DATA?.length || 0,
    });
  } catch (error) {
    console.error('Error refreshing data:', error);
    return NextResponse.json(
      { error: 'Failed to refresh data', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

