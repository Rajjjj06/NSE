import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase-admin';
import { getDatabase } from '@/lib/mongodb';
import * as XLSX from 'xlsx';

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const idToken = authHeader.split('Bearer ')[1];
    const decodedToken = await adminAuth.verifyIdToken(idToken);
    const userId = decodedToken.uid;

    // Get user preferences
    const db = await getDatabase();
    const collection = db.collection('userPreferences');
    const preferences = await collection.findOne({ userId });
    const selectedClients = preferences?.selectedClients || [];

    if (selectedClients.length === 0) {
      return NextResponse.json(
        { error: 'No clients selected' },
        { status: 400 }
      );
    }

    // Fetch latest bulk deals data
    const bulkDealsResponse = await fetch(
      `${request.nextUrl.origin}/api/nse-bulk-deals`,
      { cache: 'no-store' }
    );
    
    if (!bulkDealsResponse.ok) {
      throw new Error('Failed to fetch bulk deals data');
    }

    const bulkDealsData = await bulkDealsResponse.json();
    const allDeals = bulkDealsData.BULK_DEALS_DATA || [];

    // Filter by selected clients
    const filteredDeals = allDeals.filter((deal: any) =>
      selectedClients.includes(deal.clientName)
    );

    // Prepare data for Excel
    const excelData = filteredDeals.map((deal: any) => ({
      'Date': deal.date,
      'Symbol': deal.symbol,
      'Security Name': deal.name,
      'Client Name': deal.clientName,
      'Buy/Sell': deal.buySell,
      'Quantity Traded': deal.qty,
      'Trade Price/WATP': deal.watp,
      'Remarks': deal.remarks || '-',
    }));

    // Create workbook and worksheet
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(excelData);

    // Set column widths
    ws['!cols'] = [
      { wch: 12 }, // Date
      { wch: 15 }, // Symbol
      { wch: 30 }, // Security Name
      { wch: 35 }, // Client Name
      { wch: 10 }, // Buy/Sell
      { wch: 15 }, // Quantity
      { wch: 20 }, // Price
      { wch: 10 }, // Remarks
    ];

    XLSX.utils.book_append_sheet(wb, ws, 'Bulk Deals');

    // Generate buffer
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    // Return file
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="bulk-deals-${new Date().toISOString().split('T')[0]}.xlsx"`,
      },
    });
  } catch (error) {
    console.error('Error exporting Excel:', error);
    return NextResponse.json(
      { error: 'Failed to export Excel' },
      { status: 500 }
    );
  }
}

