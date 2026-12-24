// The clues, by difficulty and category. "Television|TV" also accepts "TV".
//   easy    one clear picture
//   medium  a scene, an action, or two things together
//   hard    ideas, sayings and wordplay
// Every clue must be drawable without letters, and suit a family.

export const LEVELS = ["easy", "medium", "hard"];
export const CATEGORIES = ["Thing", "Action", "Place", "Character", "Saying", "Movie", "Book", "Song"];

const SOURCE = {
  easy: {
    Thing: [
      "Snowman", "Pirate ship", "Umbrella", "Bicycle|Bike", "Sandwich", "Volcano", "Cactus", "Rocket|Spaceship|Rocket ship", "Guitar", "Anchor",
      "Balloon", "Birdcage", "Butterfly", "Campfire", "Candle", "Crown", "Cupcake", "Dinosaur", "Donut|Doughnut", "Drum",
      "Elephant", "Eyeglasses|Glasses|Spectacles", "Ferris wheel|Big wheel", "Fire truck|Fire engine", "Flamingo", "Giraffe", "Helicopter", "Hot air balloon", "Ice cream cone|Ice cream", "Jellyfish",
      "Kangaroo", "Kite", "Ladder", "Lobster", "Magnet", "Mushroom|Toadstool", "Octopus", "Owl", "Palm tree", "Parachute",
      "Penguin", "Pineapple", "Pizza", "Popcorn", "Porcupine|Hedgehog", "Rainbow", "Robot", "Sailboat|Sailing boat|Yacht", "Scissors", "Shark",
      "Skateboard", "Snail", "Spider web|Cobweb", "Submarine", "Sunflower", "Swing set|Swing", "Teapot", "Tent", "Toaster", "Traffic light|Stoplight",
      "Treasure chest", "Tooth|Teeth", "Trophy", "Turtle|Tortoise", "Unicorn", "Watermelon", "Whale", "Windmill", "Yo-yo", "Zipper|Zip",
      "Banana", "Bow and arrow", "Hamburger|Burger|Cheeseburger", "Birthday cake", "Igloo", "Rubber duck", "Roller coaster", "Christmas tree", "Jack-o’-lantern|Pumpkin", "Pair of socks|Socks",
    ],
    Action: [
      "Juggling", "Fishing", "Surfing", "Ice skating|Skating", "Brushing teeth", "Blowing bubbles", "Climbing a tree", "Flying a kite", "Jumping rope|Skipping rope|Skipping", "Lifting weights|Weightlifting",
      "Playing the piano", "Riding a horse", "Sleeping", "Swimming", "Bowling", "Dancing", "Taking a selfie", "Hula hooping", "Rowing a boat", "Building a sandcastle",
    ],
    Place: ["Beach", "Farm", "Castle", "Lighthouse", "Playground", "Desert island", "Treehouse", "Barn", "Bridge", "Swimming pool", "Zoo", "Mountain"],
    Character: ["Mermaid", "Ghost", "Pirate", "Astronaut", "Wizard", "Superhero", "Clown", "Dragon", "Santa Claus|Santa|Father Christmas", "Vampire", "Knight", "Alien", "Ninja", "Princess", "Witch", "Cowboy"],
    Movie: ["Finding Nemo", "Frozen", "Toy Story", "The Lion King", "Cars", "Jaws", "Up", "Titanic"],
    Book: ["The Three Little Pigs", "The Cat in the Hat", "Jack and the Beanstalk", "The Very Hungry Caterpillar", "Humpty Dumpty", "Little Red Riding Hood"],
    Song: ["Twinkle Twinkle Little Star|Twinkle Twinkle", "Baby Shark", "The Wheels on the Bus|Wheels on the Bus", "Itsy Bitsy Spider|Incy Wincy Spider", "Jingle Bells", "Happy Birthday|Happy Birthday to You", "Old MacDonald Had a Farm|Old MacDonald"],
  },
  medium: {
    Thing: [
      "Snow globe", "Disco ball", "Grandfather clock", "Vending machine", "Fortune cookie", "Message in a bottle", "Time machine", "Magic carpet|Flying carpet", "Banana peel|Banana skin", "Rubber band",
      "Fishing rod|Fishing pole", "Shopping cart|Shopping trolley", "Bunk bed", "Diving board", "Chandelier", "Hourglass|Egg timer", "Rocking chair", "Food truck", "Cuckoo clock", "Escalator",
      "Boomerang", "Bagpipes", "Trampoline", "Mousetrap", "Catapult", "Periscope", "Gingerbread house", "Metal detector", "Jack-in-the-box", "Piggy bank",
      "Slot machine", "Parking meter", "Ship in a bottle", "Bouncy castle|Bounce house", "Sushi", "Venus flytrap", "Remote control", "Smoke alarm|Smoke detector", "Tree rings", "Dog house|Kennel|Doghouse",
    ],
    Action: [
      "Walking the dog", "Parallel parking", "Walking a tightrope|Tightrope walking", "Milking a cow", "Skipping stones|Skimming stones", "Arm wrestling", "Pulling a rabbit out of a hat", "Sleepwalking", "Changing a light bulb", "Missing the bus",
      "Roasting marshmallows|Toasting marshmallows", "Walking on the moon|Moonwalk", "Getting a haircut", "Flipping pancakes", "Playing hide and seek", "Blowing out candles", "Popping a balloon", "Slipping on ice", "Bungee jumping", "Shearing a sheep",
      "Feeding the ducks", "Whitewater rafting", "Mowing the lawn", "Catching a butterfly", "Stargazing", "Sword fighting", "Riding a unicycle", "Losing a shoe", "Opening a present", "Making a snow angel",
    ],
    Place: [
      "Haunted house", "Car wash", "Airport", "Bowling alley", "Outer space|Space", "Rock concert|Concert", "Drive-in movie|Drive-in", "Bakery", "Bottom of the ocean|Bottom of the sea", "Stonehenge",
      "Eiffel Tower", "Hair salon|Hairdresser|Barber shop", "Aquarium", "Dentist’s office|Dentist", "Ski slope|Ski resort", "Hedge maze|Maze", "Leaning Tower of Pisa", "Miniature golf course|Mini golf|Crazy golf",
    ],
    Character: [
      "Cyclops", "Tooth fairy", "Headless horseman", "Mummy", "Robin Hood", "Cupid", "Sherlock Holmes", "Medusa", "Grim Reaper|Death", "Loch Ness Monster|Nessie",
      "Snake charmer", "Mad scientist", "Lifeguard", "Fortune teller", "Bigfoot|Sasquatch", "Tarzan", "Abominable snowman|Yeti",
    ],
    Saying: ["Couch potato", "Early bird", "Night owl", "Bookworm", "Black sheep", "Raining cats and dogs", "Copycat", "Chicken pox", "Butterflies in your stomach", "Party animal", "Brain freeze", "Sleeping like a log"],
    Movie: ["King Kong", "Ghostbusters", "The Wizard of Oz|Wizard of Oz", "Home Alone", "Jurassic Park", "Ratatouille", "E.T.", "Free Willy", "Night at the Museum", "Beauty and the Beast", "Edward Scissorhands", "Cloudy with a Chance of Meatballs"],
    Book: ["Moby-Dick", "Peter Pan", "Treasure Island", "Alice in Wonderland", "The Jungle Book", "Charlotte’s Web", "The Ugly Duckling", "James and the Giant Peach", "The Tortoise and the Hare", "Goldilocks and the Three Bears|Goldilocks"],
    Song: ["Yellow Submarine", "Row, Row, Row Your Boat|Row Your Boat", "London Bridge|London Bridge Is Falling Down", "Take Me Out to the Ball Game", "Frosty the Snowman", "Three Blind Mice", "Hey Diddle Diddle", "Mary Had a Little Lamb", "Pop Goes the Weasel", "Singin’ in the Rain"],
  },
  hard: {
    Thing: [
      "Traffic jam", "Déjà vu", "Black hole", "Gravity", "Echo", "Wi-Fi", "Jet lag", "Shadow", "Global warming", "Invisible ink",
      "Family tree", "Leap year", "Rush hour", "Time zone", "Optical illusion", "Food chain", "Sixth sense", "Second hand", "Blind spot", "Midnight snack",
      "Fast food", "Password", "Horsepower", "Solar eclipse|Eclipse", "Evolution", "Birthday suit", "Silence", "Deadline", "Loophole", "Domino effect",
      "Daydream", "Bad hair day", "Lost luggage", "Head start", "Trust fall",
    ],
    Action: [
      "Holding your breath", "Photobombing", "Jumping to conclusions", "Losing your memory", "Changing your mind", "Procrastinating", "Reading between the lines", "Stealing the show", "Crossing your fingers", "Eavesdropping",
      "Backing up a computer", "Forgetting someone’s name", "Pulling an all-nighter", "Saving money", "Turning back time", "Sweeping it under the rug", "Following your heart", "Making a mountain out of a molehill", "Burning the candle at both ends", "Beating around the bush",
    ],
    Place: ["Bermuda Triangle", "Cloud nine", "Area 51|Area fifty-one", "Lost and found", "Fork in the road", "Dead end", "Middle of nowhere", "Comfort zone", "The North Pole", "Atlantis", "Center of the Earth|Centre of the Earth", "Tunnel of love"],
    Character: ["Time traveler|Time traveller", "Secret agent|Spy", "Identical twins|Twins", "Backseat driver", "Imaginary friend", "Mother Nature", "Third wheel", "Man in the moon", "Guardian angel", "Devil’s advocate", "Know-it-all", "Social butterfly", "Mind reader", "Trojan horse"],
    Saying: [
      "Cold feet", "Piece of cake", "Break the ice", "Spill the beans", "Let the cat out of the bag", "When pigs fly", "Elephant in the room", "Bite the bullet", "Cry over spilled milk|Crying over spilt milk", "Needle in a haystack",
      "The last straw", "Hit the nail on the head", "Under the weather", "Wild goose chase", "Butterfingers", "Apple of my eye", "Head over heels", "Break a leg", "Hold your horses", "Barking up the wrong tree",
      "Kill two birds with one stone", "The early bird catches the worm|Early bird gets the worm", "Costs an arm and a leg", "Don’t count your chickens", "Bull in a china shop", "Green thumb|Green fingers", "Two left feet", "Walking on eggshells", "The tip of the iceberg", "A penny for your thoughts",
      "Time flies", "Skeleton in the closet", "Puppy love", "Eyes in the back of your head", "Pulling my leg", "Caught red-handed", "Frog in my throat", "Double-edged sword",
    ],
    Movie: ["Back to the Future", "The Invisible Man", "Inside Out", "Honey, I Shrunk the Kids", "Freaky Friday", "The Incredibles", "Groundhog Day", "Star Wars", "Mission: Impossible", "The Nightmare Before Christmas"],
    Book: ["Around the World in 80 Days|Around the World in Eighty Days", "Frankenstein", "Lord of the Flies", "Twenty Thousand Leagues Under the Sea|20000 Leagues Under the Sea", "Robinson Crusoe", "The Secret Garden", "Where the Wild Things Are", "The Little Prince", "The Hobbit", "The Lion, the Witch and the Wardrobe"],
    Song: ["Stairway to Heaven", "Eye of the Tiger", "Ring of Fire", "Here Comes the Sun", "Purple Rain", "Rocket Man", "Raindrops Keep Fallin’ on My Head", "Walking on Sunshine", "Somewhere Over the Rainbow|Over the Rainbow", "Total Eclipse of the Heart", "Bridge over Troubled Water"],
  },
};
export const CLUES = Object.fromEntries(LEVELS.map((level) => [level, Object.entries(SOURCE[level]).flatMap(([cat, list]) => list.map((entry) => {
  const [word, ...also] = entry.split("|");
  return also.length ? { cat, word, also } : { cat, word };
}))]));
