export const tasks={
  vehicles:'police car|fire truck|tow truck|sports car|motorcycle|dump truck|racing car|dirt bike|supercar|sport bike|semi truck|monster truck|scooter|formula car|rally car|ambulance|SUV|offroad truck|bus|motorbike|hypercar|drift car|race bike',
  animals:'lion|gorilla|horse|elephant|giraffe|hippopotamus|cat|dragon|crocodile|shark|whale|tiger|dog|zebra|rhinoceros',
  nature:'palm tree|pine tree|grass|oak tree|rock|bush|waterfall|pond',
  track:'traffic cone|road barrier|road tunnel|water slide|swimming pool|rainbow|fire flames|asphalt road|speed bump|bridge|ramp|water surface|football|dice|beach ball',
  city:'city building|skyscraper|gas station|street lamp|house|city block|parking garage|traffic light',
  interior:'coffee shop|gym equipment|sofa|treadmill|coffee machine|gym room|cafe interior|chair|table|dumbbell|bed|bar stool|bookshelf|weight bench',
  accessories:'sunglasses|car tire|alloy wheel|backpack|sneakers|helmet|car spoiler|racing seat|steering wheel|racing suit|man body|woman body'
}

// Keep existing keys intact. A more specific query creates a separate history entry.
const expansion={
  vehicles:'police sedan|police suv|highway patrol|ambulance van|fire engine|ladder truck|rescue truck|flatbed tow truck|motor scooter|underbone motorcycle|maxi scooter|naked bike|cafe racer|cruiser motorcycle|chopper motorcycle|touring motorcycle|sportbike|supersport|superbike|trail bike|motocross|enduro|adventure motorcycle|supermoto|quad bike|utv|trike|bmx|mountain bike|monster pickup|4x4 pickup|rock crawler|long suv|dune buggy|dragster|go kart|school bus|double decker bus|camper van|cargo van|single cab|double cab|box truck|refrigerated truck|flatbed truck|wingbox|tanker truck|garbage truck|car carrier|logging truck|cabover|long nose truck|container trailer|lowboy trailer|double trailer|mining truck|concrete mixer|mobile crane|service truck|excavator|wheel loader|bulldozer|forklift|road roller|tractor|combine harvester|farm trailer|hatchback|sedan|wagon|mpv|minibus|compact suv|crossover|taxi|limousine|electric car|classic car|jet ski|speedboat|sailboat|pirate ship|cargo ship|helicopter|light aircraft|hot air balloon|camera drone',
  sport:'jdm coupe|performance sedan|muscle car|roadster|mid engine coupe|electric hypercar|electric sedan|touring car|gt3|gt4|stock car|endurance prototype|time attack|hill climb',
  track:'rainbow bridge|spiked pendulum|soccer ball|bowling ball|steel ball|windmill|buoy|dock|anchor|sail|treasure chest|festival tent|lantern|modular road|road curve|hairpin|road junction|roundabout|road slope|sidewalk|curb|road markings|start line|checkpoint|finish line|pit lane|wet asphalt|cracked asphalt|concrete road|paving|wood planks|perforated steel|dirt road|gravel|mud|sand|ice|snow|suspension bridge|glass bridge|broken bridge|drawbridge|overpass|mountain tunnel|ventilation fan|column|halfpipe|loop ramp|spiral ramp|wall ride|tube slide|landing ramp|concrete barrier|guardrail|tire stack|crate|pallet|barrel|hay bale|pothole|broken glass|rotating hammer|roller|piston|sliding gate|moving platform|river|lagoon|fountain|ocean waves|foam|ripples|splash|embers|smoke|steam|rain|fog|dust|sparks|skid marks|debris|neon',
  animals:'cheetah|buffalo|antelope|cow|bull|goat|sheep|deer|bear|wolf|monkey|rabbit|camel|great white shark|whale shark|blue whale|orca|dolphin|manta ray|sea turtle|octopus|fish school|eagle|seagull|parrot|winged dragon|sea dragon|dinosaur',
  nature:'flower|cactus|coconut tree|deciduous tree|orchard|wheat|corn|hedge|irrigation|sand dune|coral|cliff|mountain|glacier|beach|island|sunrise sky|day sky|sunset sky|night sky',
  city:'apartment|shop|shopping mall|office building|school|hospital|police station|fire station|auto workshop|garage|warehouse|harbour|stadium|grandstand|road sign|bus stop|bench|planter|hydrant|billboard|power pole|trash can|crosswalk|kiosk',
  accessories:'race driver|biker|mechanic|police officer|firefighter|paramedic|construction worker|barista|athlete|coach|pedestrian|spectator|jacket|t shirt|uniform|gloves|trousers|racing shoes|boots|cap|visor|watch|bag|slick tire|rain tire|offroad tire|snow tire|motorcycle tire|truck wheel|steel rim|spoke wheel|lug nut|brake disc|brake caliper|car hood|bumper|grille|widebody|fender|splitter|diffuser|side skirt|side mirror|headlight|lightbar|exhaust|roof rack|tow hook|trailer|racing harness|seat belt|dashboard|instrument cluster|pedals|gear lever|roll cage',
  interior:'floor|wall|ceiling|stairs|door|window|curtain|lamp|power outlet|indoor plant|carpet|coffee table|tv|console|desk|computer|office chair|cabinet|double bed|mattress|pillow|nightstand|wardrobe|mirror|sink|shower|bathtub|toilet|kitchen cabinet|stove|fridge|oven|dining table|cookware|tableware|reception desk|locker|yoga mat|exercise bike|rowing machine|elliptical|kettlebell|barbell|weight plate|squat rack|cable machine|leg press|punching bag|cafe facade|terrace|counter|cash register|menu board|pastry display|espresso machine|coffee grinder|coffee dripper|kettle|coffee cup|coffee beans|stool|minimalist room|industrial interior|tropical interior|luxury interior|retro room|sci fi interior'
}
for(const [group,list] of Object.entries(expansion)){
  tasks[group]=[...new Set([...(tasks[group]?.split('|')??[]),...list.split('|')])].join('|')
}
export const priority=new Set([
  ...expansion.vehicles.split('|cargo van')[0].split('|'),
  'cargo van','ambulance','monster truck','motorcycle','scooter','fire truck','tow truck',
  // Sahara Riders
  'sand dune','orchard','irrigation',
  // Rainbow Lagoon
  'rainbow bridge','lagoon','great white shark','shark','buoy','beach ball','splash',
  // Dice Highway
  'dice','spiked pendulum','soccer ball','bowling ball','steel ball',
  // Pirate Festival
  'pirate ship','dock','sail','anchor','treasure chest','windmill','hot air balloon','festival tent','lantern'
])

tasks.vehicles+='|sci fi vehicle 001|sci fi vehicle 022'
