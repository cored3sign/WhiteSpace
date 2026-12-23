class_name Words
## Secret words, by category. The categories match the clue shapes.

const LISTS := {
	"Thing": [
		"Umbrella", "Bicycle", "Lighthouse", "Sandwich", "Volcano", "Telescope", "Snowman", "Cactus", "Rocket", "Guitar",
		"Anchor", "Backpack", "Balloon", "Bathtub", "Birdcage", "Bridge", "Broom", "Bunk bed", "Butterfly", "Campfire",
		"Candle", "Castle", "Chandelier", "Chess piece", "Cloud", "Compass", "Crown", "Cupcake", "Diving board", "Dolphin",
		"Donut", "Door handle", "Dragon", "Drum", "Elephant", "Escalator", "Eyeglasses", "Feather", "Ferris wheel", "Fire truck",
		"Fishing rod", "Flamingo", "Fountain", "Giraffe", "Hammock", "Headphones", "Helicopter", "Hot air balloon", "Hourglass", "Igloo",
		"Jellyfish", "Kangaroo", "Kite", "Ladder", "Lawn mower", "Lobster", "Magnet", "Mailbox", "Mermaid", "Microphone",
		"Mushroom", "Octopus", "Owl", "Paintbrush", "Palm tree", "Parachute", "Penguin", "Pineapple", "Pirate ship", "Pizza",
		"Popcorn", "Pretzel", "Rainbow", "Robot", "Rocking chair", "Roller skates", "Sailboat", "Scarecrow", "Scissors", "Seahorse",
		"Shopping cart", "Skateboard", "Skeleton", "Snail", "Spider web", "Staircase", "Submarine", "Sunflower", "Swing set", "Teapot",
		"Tent", "Toaster", "Traffic light", "Treasure chest", "Treehouse", "Trophy", "Tuba", "Unicorn", "Watering can", "Whale",
		"Wheelbarrow", "Windmill", "Wishing well", "Yo-yo", "Zipper",
	],
	"Action": [
		"Juggling", "Fishing", "Sneezing", "Surfing", "Ice skating", "Brushing teeth", "Blowing bubbles", "Climbing a tree", "Walking the dog", "Rowing a boat",
		"Baking a cake", "Bowling", "Camping", "Doing a cartwheel", "Digging a hole", "Flying a kite", "Gardening", "Hula hooping", "Ironing", "Jumping rope",
		"Knitting", "Lifting weights", "Milking a cow", "Painting a fence", "Playing chess", "Playing the piano", "Riding a horse", "Scuba diving", "Skydiving", "Sleepwalking",
		"Snorkeling", "Snowboarding", "Stargazing", "Tying a shoe", "Taking a selfie", "Tightrope walking", "Washing dishes", "Waterskiing", "Yawning", "Yoga",
	],
	"Movie": [
		"Jaws", "Titanic", "Frozen", "Toy Story", "The Lion King", "Finding Nemo", "Star Wars", "Jurassic Park", "Ghostbusters", "King Kong",
		"The Wizard of Oz", "Up", "Home Alone", "Back to the Future", "E.T.", "Ratatouille", "Cars", "The Karate Kid", "Babe", "Free Willy",
		"Night at the Museum", "Singin' in the Rain", "Rocky", "The Incredibles", "Chicken Run",
	],
	"Book": [
		"Moby-Dick", "Peter Pan", "Dracula", "Frankenstein", "Treasure Island", "Alice in Wonderland", "The Jungle Book", "Robinson Crusoe", "The Secret Garden", "Charlotte's Web",
		"The Time Machine", "The Little Prince", "Around the World in 80 Days", "The Three Little Pigs", "Jack and the Beanstalk", "The Cat in the Hat", "The Hobbit", "Black Beauty", "The Ugly Duckling", "Goldilocks and the Three Bears",
		"The Very Hungry Caterpillar", "The Invisible Man", "The Tortoise and the Hare", "Little Red Riding Hood", "Twenty Thousand Leagues Under the Sea",
	],
	"Song": [
		"Twinkle Twinkle Little Star", "Yellow Submarine", "Row, Row, Row Your Boat", "Jingle Bells", "Itsy Bitsy Spider", "Old MacDonald Had a Farm", "London Bridge", "Frosty the Snowman", "Take Me Out to the Ball Game", "Pop Goes the Weasel",
		"The Wheels on the Bus", "You Are My Sunshine", "Baby Shark", "Purple Rain", "Ring of Fire", "Firework", "Umbrella", "Eye of the Tiger", "Stairway to Heaven", "Here Comes the Sun",
		"Hey Diddle Diddle", "Three Blind Mice", "Mary Had a Little Lamb", "Rocket Man", "Happy Birthday",
	],
}

var _decks := {}  # category -> shuffled words not used yet
var _last := ""


## Draws a [category, word] pair. No word repeats until its category runs out.
func draw() -> Array[String]:
	# Mostly things and actions, which suit quick rounds.
	var bag := ["Thing", "Thing", "Thing", "Action", "Action", "Movie", "Book", "Song"]
	var category: String = bag.pick_random()
	if category == _last and category != "Thing":
		category = "Thing"
	_last = category
	if _decks.get(category, []).is_empty():
		var deck: Array = LISTS[category].duplicate()
		deck.shuffle()
		_decks[category] = deck
	return [category, _decks[category].pop_back()]
