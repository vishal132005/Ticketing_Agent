import supabase from '../config/supabase'

async function seedCSMVS() {
    const csmvsData = {
        google_place_id: null,
        provider: 'manual',
        external_id: 'node:322765381', // Placeholder OSM ID, matching may require updating
        museum_name: 'Chhatrapati Shivaji Maharaj Vastu Sangrahalaya',
        description: 'Formerly the Prince of Wales Museum of Western India, it is one of the premier art and history museums in India.',
        currency: 'INR',
        free_entry: false,
        is_partner: true,
        
        official_website: 'https://csmvs.in/',
        official_booking_url: 'https://csmvs.in/tickets',
        official_events_url: 'https://csmvs.in/events',
        
        galleries: [
            'Indian Sculptures',
            'Miniature Paintings',
            'Himalayan Art',
            'Decorative Arts',
            'Japanese Art',
            'Textiles and Costumes',
            'Money and Coins',
            'Natural History',
            'Jewellery',
            'European Paintings',
            'Arms and Armour'
        ],
        
        opening_hours: [
            'Monday: 10:15 AM - 6:00 PM',
            'Tuesday: 10:15 AM - 6:00 PM',
            'Wednesday: 10:15 AM - 6:00 PM',
            'Thursday: 10:15 AM - 6:00 PM',
            'Friday: 10:15 AM - 6:00 PM',
            'Saturday: 10:15 AM - 6:00 PM',
            'Sunday: 10:15 AM - 6:00 PM'
        ],
        
        photography_rules: 'Photography allowed without flash. Tripods not permitted.',
        
        events_json: [
            {
                title: 'Ancient Sculptures of India',
                dateRange: 'Ongoing',
                description: 'A special curated walkthrough of the sculpture gallery.',
                sourceUrl: 'https://csmvs.in/events'
            }
        ],
        
        ticket_price_adult: 200,
        ticket_price_child: 40,
        ticket_price_senior: 100,
        
        last_verified_at: new Date().toISOString()
    }

    const { error } = await supabase
        .from('museum_enrichment')
        .upsert(csmvsData, { onConflict: 'external_id', ignoreDuplicates: false })

    if (error) {
        console.error('Error seeding CSMVS data:', error)
    } else {
        console.log('CSMVS verified data seeded successfully.')
    }
}

seedCSMVS()
