/* ==========================================================================
   Personal Paws Rehoming — Editable Site Configuration
   Customize payment handles, puppy details, and ZIP fallbacks here.
   ========================================================================== */

window.LONGTAIL_CONFIG = {
  brandName: 'Personal Paws Rehoming',
  feePerPuppy: 150,
  starterBundleItems: 'Any supplies and care records specifically listed on the individual dog profile',

  // Update these with your real receiving details before going live
  paymentAccounts: {
    paypal: {
      id: 'paypal',
      name: 'PayPal',
      subtitle: 'Instant checkout via PayPal Friends & Family or Goods',
      logoUrl: 'https://cdn.simpleicons.org/paypal/00457C',
      fallbackMark: 'PP',
      handle: '',
      displayLabel: 'PayPal Email / Handle',
      instructions: 'Send the exact rehoming total to the PayPal address below, include your full name in the note, and upload a screenshot of your completed confirmation.'
    },
    cashapp: {
      id: 'cashapp',
      name: 'Cash App',
      subtitle: 'Fast mobile transfer with $Cashtag confirmation',
      logoUrl: 'https://cdn.simpleicons.org/cashapp/00C244',
      fallbackMark: '$',
      handle: '',
      displayLabel: 'Cash App $Cashtag',
      instructions: 'Send the exact rehoming total to the $Cashtag below, enter your full name in the "For" field, and upload your Cash App payment receipt.'
    },
    zelle: {
      id: 'zelle',
      name: 'Zelle',
      subtitle: 'Direct bank-to-bank transfer with zero transfer fees',
      logoUrl: 'https://cdn.simpleicons.org/zelle/6D1ED4',
      fallbackMark: 'Z',
      handle: '',
      displayLabel: 'Zelle Email / Enrolled Phone',
      instructions: 'Open your banking app, send the exact rehoming total via Zelle to the enrolled email below, and upload your transfer confirmation screenshot.'
    },
    crypto: {
      id: 'crypto',
      name: 'Crypto (BTC / ETH / USDT / USDC)',
      subtitle: 'On-chain transfer with instant wallet copy & live estimate',
      logoUrl: 'https://cdn.simpleicons.org/bitcoin/F7931A',
      fallbackMark: 'BTC',
      instructions: 'Select your preferred digital asset below, send the estimated USD equivalent, and upload your transaction hash screenshot or confirmation receipt.',
      networks: {
        BTC: { label: 'Bitcoin (BTC)', rateUsd: 96000, address: '' },
        ETH: { label: 'Ethereum (ETH)', rateUsd: 3350, address: '' },
        USDT: { label: 'Tether (USDT - ERC20/TRC20)', rateUsd: 1, address: '' },
        USDC: { label: 'USD Coin (USDC - Base/ETH)', rateUsd: 1, address: '' }
      }
    },
    ach: {
      id: 'ach',
      name: 'ACH Bank Transfer',
      subtitle: 'Standard US bank routing & account deposit',
      logoUrl: 'https://cdn.simpleicons.org/wise/0F2E3D',
      fallbackMark: 'ACH',
      accountName: '',
      bankName: '',
      routingNumber: '',
      accountNumber: '',
      instructions: 'Initiate an ACH transfer using the bank details below, put your full name in the memo, and upload your bank confirmation receipt.'
    }
  },

  // 5 Long-Haired Dachshund Puppies mapped to all 10 attached real photos
  puppies: [
    {
      id: 'willow',
      name: 'Willow',
      gender: 'Female',
      age: '9 Weeks Old',
      coat: 'Silver & Tan Long-Haired Dapple',
      weight: '2.6 lbs',
      fee: 150,
      traits: ['Affectionate', 'Gentle', 'Blue-Flecked Eyes', 'Potty-Pad Started'],
      blurb: 'Sweet silver-and-tan dapple girl with soft feathered ears and expressive blue-flecked eyes. Loves curling up right beside you after playtime.',
      health: 'Medical and vaccination records must be confirmed with the current caregiver and an independent licensed veterinarian.',
      photos: [
        'assets/images/puppy-02.jpg',
        'assets/images/puppy-09.jpg',
        'assets/images/puppy-01.jpg'
      ]
    },
    {
      id: 'maple',
      name: 'Maple',
      gender: 'Female',
      age: '9 Weeks Old',
      coat: 'Shaded Cream & Sable Piebald',
      weight: '2.4 lbs',
      fee: 150,
      traits: ['Calm', 'Cuddly', 'White Forehead Blaze', 'Kid-Friendly'],
      blurb: 'Gentle piebald female with a creamy white chest, warm sable mask, and dark silk ears. Observant, calm, and quick to bond with her person.',
      health: 'Ask the current caregiver for feeding, vaccination and deworming records; confirm medical details with a licensed veterinarian.',
      photos: [
        'assets/images/puppy-06.jpg',
        'assets/images/puppy-04.jpg'
      ]
    },
    {
      id: 'jasper',
      name: 'Jasper',
      gender: 'Male',
      age: '9 Weeks Old',
      coat: 'Blue & Tan Long-Haired Dapple',
      weight: '2.9 lbs',
      fee: 150,
      traits: ['Playful', 'Curious', 'Bold Markings', 'Loves Toys'],
      blurb: 'Outgoing blue-and-tan dapple boy with symmetrical tan eyebrows and marbled silver coat. Always first to explore a squeaky toy or soft blanket.',
      health: 'Request current health and care records from the caregiver before making a decision.',
      photos: [
        'assets/images/puppy-07.jpg',
        'assets/images/puppy-08.jpg',
        'assets/images/puppy-03.jpg'
      ]
    },
    {
      id: 'biscuit',
      name: 'Biscuit',
      gender: 'Male',
      age: '9 Weeks Old',
      coat: 'Light Fawn / Isabella & White',
      weight: '2.5 lbs',
      fee: 150,
      traits: ['Sweet-Natured', 'Soft Coat', 'Light Eyes', 'Lap Pup'],
      blurb: 'Rare soft fawn-and-white boy with a snowy forehead stripe and steel-blue eyes. Loves quiet naps, belly rubs, and following footsteps around the room.',
      health: 'Ask the current caregiver for age, health, socialization and care history before applying.',
      photos: [
        'assets/images/puppy-05.jpg',
        'assets/images/puppy-04.jpg'
      ]
    },
    {
      id: 'milo',
      name: 'Milo',
      gender: 'Male',
      age: '9 Weeks Old',
      coat: 'Black & Tan Piebald',
      weight: '2.8 lbs',
      fee: 150,
      traits: ['Loyal', 'Bright-Eyed', 'Classic Markings', 'Alert'],
      blurb: 'Handsome black-and-tan piebald boy with crisp tan eyebrows and glossy wavy ears. Cheerful, attentive, and eager to learn routines quickly.',
      health: 'Ask the current caregiver for feeding and medical records; verify health details with a licensed veterinarian.',
      photos: [
        'assets/images/puppy-10.jpg',
        'assets/images/puppy-03.jpg',
        'assets/images/puppy-04.jpg'
      ]
    }
  ],

  // Complete 10-Photo Actual Litter Gallery
  litterGallery: [
    { src: 'assets/images/puppy-01.jpg', caption: 'Willow — Silver Dapple Portrait' },
    { src: 'assets/images/puppy-02.jpg', caption: 'Willow — Seated on Green Throw' },
    { src: 'assets/images/puppy-03.jpg', caption: 'Jasper & Milo — Naptime Together' },
    { src: 'assets/images/puppy-04.jpg', caption: 'Full Litter — Cozy Bed Group Shot' },
    { src: 'assets/images/puppy-05.jpg', caption: 'Biscuit — Light Fawn & White' },
    { src: 'assets/images/puppy-06.jpg', caption: 'Maple — Shaded Cream Piebald' },
    { src: 'assets/images/puppy-07.jpg', caption: 'Jasper — Blue & Tan Dapple' },
    { src: 'assets/images/puppy-08.jpg', caption: 'Jasper — Silver Plaid Blanket' },
    { src: 'assets/images/puppy-09.jpg', caption: 'Willow — Full Coat Dapple View' },
    { src: 'assets/images/puppy-10.jpg', caption: 'Milo — Black & Tan Piebald' }
  ],

  // Local ZIP fallback map (API lookup runs first via zippopotam.us)
  zipFallback: {
    '70541': { city: 'Grand Coteau', state: 'LA' },
    '70501': { city: 'Lafayette', state: 'LA' },
    '70503': { city: 'Lafayette', state: 'LA' },
    '70508': { city: 'Lafayette', state: 'LA' },
    '70570': { city: 'Opelousas', state: 'LA' },
    '70801': { city: 'Baton Rouge', state: 'LA' },
    '70112': { city: 'New Orleans', state: 'LA' },
    '91331': { city: 'Arleta', state: 'CA' },
    '91342': { city: 'Sylmar', state: 'CA' },
    '90001': { city: 'Los Angeles', state: 'CA' },
    '10001': { city: 'New York', state: 'NY' },
    '60601': { city: 'Chicago', state: 'IL' },
    '77001': { city: 'Houston', state: 'TX' },
    '75201': { city: 'Dallas', state: 'TX' },
    '33101': { city: 'Miami', state: 'FL' },
    '30301': { city: 'Atlanta', state: 'GA' }
  }
};
