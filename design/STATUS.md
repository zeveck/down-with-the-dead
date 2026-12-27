# Down With the Dead

## Requests

1. (typed) Yes, the next survivor starts from the roof. I'd prefer a taller building. Or else you can choose how many floors from, say, 25, 50, 100. Your between-run unlocks sound good. It'd be fun to somehow do a nod cameo to Bruce Willis's John McClaine. It could just be he's one of the survivors and says "yippee kay yay" when you find him and when he starts his runs or something. Let's do /gamegen --plan-only --mockups 20 --share-design --art-sheet --gamepad --saves --budget 50 --feedback
   - The game description it refers to (the draft prompt agreed in chat, from the transcript of PXL_20261127_005546424.mp4, with the person's answers folded in), passed to gamegen as: "A side-scrolling 2D action roguelike for desktop and phones. The zombie apocalypse has begun and a horde has chased a small group of survivors to the roof of a skyscraper. The goal is to fight your way down, floor by floor, and get out at the street. The building: a cutaway side view of a tall office tower, newly generated for every run. Before a run the player chooses the tower's height: 25, 50 or 100 floors (taller is preferred; 100 is the full experience), split into themed zones (executive suites, offices, labs, mall and lobby). Each floor is a row of rooms joined by doors, stairwells, elevator shafts and air vents. You can see the layout of a room you haven't entered, but it's dimmed and you can't see who or what is inside. Opening the door reveals it, zombies included. Rooms can hold zombies of several kinds, building security (turrets, laser tripwires, lockdown doors), loot, and explosive fuel drums you can shoot to kill a whole room at once. Special rooms: a security office whose cameras reveal nearby floors, a records room with blueprints that reveal a floor's layout and shortcuts, and vents that let you skip past rooms. Dying is the point: you play one survivor at a time, and each wears a black-box recorder that radios back to the roof. When a survivor dies, everything they uncovered (room layouts, enemies, traps, loot spots) stays revealed on the map for the next survivor, who then sets out from the roof, so each life gets further than the last. You start with 3 survivors. Rescuing trapped survivors in rooms adds them to your crew for the rest of the run. Lose the whole crew and the run is over. Reach the street and you've beaten that tower. The crew: every survivor has a distinct weapon and personality, such as dual pistols, a shotgun, a silenced pistol, or a demolitions expert with grenades. There are also rare secret characters found by searching the right room: a combat robot you can activate in a research lab, and a vampire sleeping in a coffin in a locked room. A nod to 80s action movies: one rescuable survivor is a wisecracking barefoot off-duty cop in a torn, grimy undershirt, an original homage character (not using any real film character's name, actor likeness or exact catchphrase), who shouts an original whooping cowboy-style one-liner when you rescue him and every time he starts a run. These are campy, original, over-the-top action heroes. Between runs: supplies collected during a run unlock new weapons, new crew types and black-box sensor upgrades. Better sensors record more when a survivor dies: whole floors instead of single rooms, enemy types, hidden rooms. The tone is gritty but fun: pixel art, punchy shooting, and a quick restart after every death."

2. (typed) I would like the plan to include at least mocks of all character graphics.
3. (typed, about the passability rule) Correct, we have to avoid all soft locks. But we COULD have a "detonate" button or something that lets the player just blow themselves up to get their "death" in such a situation. The question is if that fits gameplay or is just covering for lazy level design. If the latter, we should fix all paths. But if that means making it too easy, we should consider. Thoughts?
4. (typed, approving Last Stand) I like it. Proceed.
5. (typed) It could, plotwise, be the player hits an Overload button on the black box, perhaps. That would let it do what you said, maybe getting an extra pulse of scanning, but, it blows up.
6. (typed) That'd also make it sensible to perhaps be able to upgrade it.
7. (typed, renaming) I don't love that name. Propose some others. / Let's use Dead Drop if that name is available and doesn't clash with a real product in a worrying way. / Last One Down isn't a very good name. / Down With the Dead is good.
8. (typed, approving the plans page) yes
9. (typed, about the music) What kind of music / mood are we thinking? 80s action movie?
10. (typed) We'll have to re-ask that once the game is playable. Perhaps we should capture it in the plan in a music-discussion section that includes the above explanation.
11. (typed) /gamegen --continue --publish --no-confirm --art-sheet --feedback Make sure we have cool pixel effects and fun animations. We want quality, sometimes flashy fun. Like an 80s action movie. Make the explosions fun would be great, especially if they felt a little non-deterministic but predictable.
12. (typed) /gamegen --change The game should offer easy access to some kind of sound check interface that let's them play all the sounds from the game in a fun way, ideally showing accompanying graphics where sensible. This could deserve some spend of its own to make it fun. Add $10 to budget.
13. (typed) The credits should attribute game idea to Derek Z, with contributions from Dennis C, Sera G, and Rich C.
14. (typed) We should also play-test a full tower and there should be another fun and polish pass. Add $10 to budget.
15. (typed) Then --publish --no-confirm
16. (typed) "Every death is a map." isn't great on the social image. Where else does that appear?
17. (typed) "One way out: down." is better, though on the social card it shouldn't have a period. But I'm leaning more towards just dropping it and republishing. That'll mean twaking layout since you left space ro it.
18. (typed) "Every day is a map." just isn't very compelling and " a zombie tower roguelike where every death is a map" in the tab title just seems oddly wordy like an AI jammed it in
19. (typed) ""Send a crew of 80s action heroes down a zombie-filled skyscraper, one survivor at a time." is also a little overly descriptive. "Send your crew down a zombie-filled skyscraper, one survivor at a time, each sending back info to help the rest." or something, though that's a little flat too.
20. (typed, about the description) I like " Every fallen hero lights the way for the next." but I dunno about "hero" being in there. / 2 ("Each one who falls lights the way for the next.")
21. (typed) DWtD should NOT be showing the credits on the title screen like that. That's weird.
22. (typed) It doesn't need "Sound Check" on the top main menu. It's already in Settings, which is fine.
23. (typed) Fix those and re-publish no-confirm.
24. (typed) On game start the hero runs in too quickly. I should get to pick the survivor each time I hit the roof, including on start, and THEN they should head in.
25. (typed) It's weird for "kick" to take out a zombie? / But "kick" is also a mechanic when the zombie is attacking you? Would that go right to take down?
26. (typed) But I just kicked a zombie that was jumping me and it took him down in one hit. Intentional? Zomebies shouldn't just be waiting at the door for you when the next survivor goes down. It's reasonable they want back to wandering the floor?
27. (typed) Should all Takedown "stomp" or should it be per character? It's okay to keep it one, but it might be more fun to have variety, just not sure what they'd be.
28. (typed) Yes, give each their own takedown. You can generate new images rather than draw in code if it helps quality. Yes, we should do 6 and /gamegen:gamegen --controls to let the user choose between the canned options or remap.
29. (typed) Once you land all this, do a --bugcheck pass, the --fix all or otherwise fix them all, then publish no-confirm and report.
30. (typed) The overload explosion should be much cooler.
31. (typed) It looks like it makes a bubble, which is weird.
32. (typed) It should probably have a special effect explosion that looks awesome.
33. (typed) It should also be easy to toggle showing key controls on the screen perhaps. It showed them when I first started then they vanished and I couldn't remember what did what, but I can see not wanting them all the time, and it may partly be due to the awkward layout.
34. (typed) Sounds good. Proceed and report when ready.
35. (typed, about the up arrow) Does the up arrow tend to do anything? / It should also be usable to take the stairs down.
36. (typed) That it always says E to open door makes it less slear I could S or K on the door as well. Not sure how to prompt without getting too noisy, but to consider.
37. (typed) Once all is fixed publish no-confirm and report.
38. (bug check, per request 29) --bugcheck, then fix them all, then publish no-confirm and report.
39. (typed) Graphically, why is the door on the roof so huge compared to the character? It looks great if not for that, but we need to fix it probably since it's the initial impression and weird?
40. (typed) When you're selecting should it show a character card with stats/loadout or something?
41. (typed) Do we find weapons in the tower or just what we start with? It'd be fun to have, say, 20-30 weapons you can find that randomize on different runs. Kinda like Enter the Gundeon. Some can be silly or move references. Usable, fun, good graphics.
42. (typed) Sounds good. Proceed as you think best and republish.
43. (typed) Do we need a wider variety of zombies for the tall tower? Worth keeping in mind to keep the game interesting.
44. (typed) I like the idea of adding all of those and then another polish pass and another bugcheck/fix round, then publish no-confirm and report.
45. (typed) the delay before showing the controls for the door is too short so we end up showing them all every time. the idea is okay, but we should wait longer before expanding the list
46. (typed) Also can we improve the hero's walk graphics a little. what we have is okay, but not great
47. (typed) the fuzz screen when you did should wait longer or, better probably, require the user to hit a button to proceed back to the roof
48. (typed) The lockdown trap is pretty awesome but (1) the character saying "Next floor." is confusing, (2) I kept getting hit at the start of the next wave seemingly unavoidably because stuff just appeared on me, and (3) after I shot everyone there was a confusing moment where I didn't know there were waves or what was going on. If anything said Wave 1, I missed it. It made sense once I got the wave idea.
49. (typed) Supplies don't stand out another
50. (typed) Making your way back to where you'd been is a little tedious. Maybe some zombies SHOULD respawn? Not sure.
51. (typed) Would respawning enemies and supplies make sense? Then you know where they are and can plan using the map. Are you able to bring up the map mid-run? I like the idea that the elevator gives you a solid jump-back every 5 floors, so I'd prefer to just make it more interesting when you do play your way back through. I even wonder if it should reset doors, but now you know who's in every room. Debating. Thoughts?
52. (typed) Hrm. You're right about making the Overload have value. Unless you just gain XP from all kills that translates into loot.
53. (typed) so you just get some supplies from killing zombies. we just need to keep the prices reasonable so you don't just get so much to buy everything instantly but not make stuff annoyingly expensive, though, better things cost more, of course
54. (typed) Could we have respawn be a toggle in settings for now? So whether a run re-spawns enemies can be turned on/off? Maybe also a restock toggle that determines whether supplies stay empty, restock half, or restock full?
55. (typed) This way I could try the game different ways.
56. (typed) With respawns on, is there also a "deepest floor" checkbox or toggle? / sure
57. (typed) See Screenshot_20261127-222101.png. On mobile it just says "USE" but not what to use, and it's unclear how to do anything other than Ease the door open and it never expanded the prompt?
58. (typed) Is there a way to force PWA install? Or for an PWA installed app to update? Should we put it in settings somewhere?
59. (typed) So we can trigger updates, just not install?
60. (typed) Oh, yes, like on Android an Install popup appears, but it's random and seldom. If we can prompt that, great.
61. (typed) Should we file an issue explaining what we want to add?
62. (typed) I wonder if all games would want it so prominent or if it's another flag? We have a lot of flags though. but it could be --pwa on|off|hidden? right now it's k inda hidden? it's THERE but random seeming? good/bad?
63. (typed) okay, guild it and file an issue proposing it for gamegen when it's a pwa game
64. (typed, approving the gamegen issue) yes
65. (typed) I should be able to kick explosive barrels to cause them to roll down the hallway so I can shoot them as they move.
66. (typed) publish and report when current fixes are landeds
67. (typed) Why does the "Who goes down?" prompt on the room sometimes show AD and sometimes left/right arrows? / I just used arrows, but all full page reloads goes back to AD / Showing both is noisy and seldom the right answer
68. (typed) On the first floor I see a room where there are two supplies I can get then two slightly smaller ones I can't. I think they're in the background, but let's not show things that look just like things I can get, but can't
69. (typed) I feel like I should be able to use down to drop out of the vent instead of up?
70. (typed) I'm stepping in something that's hurting me? What is it? / Early on. Maybe it's shiny? It's really unclear what it is. Oh. It may be broken glass, but it' sjust randomly everywhere. Is thi sbecause I'm Nick? if so, we need to tone this way down or drop the broken glass idea. / Him having an extra thing that's dangerous just to force the line is meh
71. (typed) Why do we have Mags II? Who looks identical to Mags? Am I missing a joke? / I don't understand. Why would we ever rescue somebody we have? / How do you unlock people? / Named newcomers is fine. Can make new art if it makes it read better, but I'm not sure, since these aren't additional characters, but purposely rehashes?
72. (typed) They may need alternate lines? It's okay to generate some more. / Not saying all of that they need to, just, maybe a cheap way to differentiate or lean into the joke, depending. / But I think it's better for exactly the reason you gave / And it's not much spend//effort
73. (typed) when done that, also fix the issues that landed and publish no-confirm and report
74. (typed) The Update on the main screen makes sense when it detects we're behind, but I don't think we need the Install button on the main screen since it's in the Settings menu?
75. (typed) publish it now (run as `/gamegen --out down-with-the-dead --publish --no-confirm`)
76. (typed) I found Lorraine and Nick right away, within the top 2 floors. That feels too quick/easy? Also, the "wall switch" to unlock "locked down" stuff is over hard to see. It should probably tend to be more visible and slightly further from the door. Please fix and publish no-confirm.
77. (typed) The point is probably we have too many rescues too early/easy. They're a great mechanic, but 2 rescues but no weapons found in the same 3 floor run isn't great. It should be a nice mix of the different sorts of things.
78. (typed) The point is mostly just to spread it out and ensure variety in the secrets. The prior run I found both a weapon and hidden room I had to blow up with a barrel, which was AWESOME. Obviously sice it's rougelike and the tower regens it'll change run by run, but the flow/balance shouldn't be a bunch of one of the things and none of the others.
79. (typed) We shouldn't be cramming in a bunch of backwards compat concerns unless they are trivial.
80. (typed) The "early weapon" shouldn't be before floor 2 or 3.
81. (typed) It'd be great to always have, say, a weapon, a hidden room, and a rescue in the top 5 floors, probably none on the first.
82. (typed) But I'm just hand waving the idea
83. (typed) The lockdown door is a little confusing. It blocks my progress but appears like 2d view of a door that's facing me, but it seems like it's meant to be more like a door that's slammed down in my way. In some rooms it just appears in the middle of room. It needs to look a little more like it's in my way. / I found a shotgun but it was nearly hidden by a door. Found weapons should always been fairly prominent/visible so you can't miss them and are excited to see them. / An exploding barrel can throw a zombie through a locked door, which is confusing. They should just hit the door or bounce back, not just go through it like it's not there.
84. (typed) Please fix and publish with all these.
85. (typed) I found a security camera thing and flipped it and it says ON AIR but nothing else happened? What's it supposed to have done?
86. (typed) I bought the silenced SMG which is Whisper's alterante and it says "pick it on the crew card" but I didn't see any way to do so?
87. (typed) That's a cool thing for the security cam to do, but we have to make it more visible that that's what happened somehow.
88. (typed) I wasn't saying it had to equip it right away, though that probably makes sense. But what did it mean to select it on the crew card?
89. (typed) I'm on the roof looking at the crew card for Whisper and see no way to toggle the weapon
90. (typed) What does Whisper's smoke do?
91. (typed) I STILL don't see the control. Also, somehow left/right arrows again dropped to AD just from me using the elevator or something.
92. (typed) Yea, but you said it worked before the fix. I don't see a gold bar near her weapon on the card. It says SILENCED PISTOL and SIGNATURE SILENT but nothing else
93. (typed) Saying "AGAIN" when I click a portrait is confusing/weird and we shouldn't do that unless I'm missing something. The user can figure out to double click or to click SEND
94. (typed) What did you mean by the "crew card"?
95. (typed) Even entering the building with her, I don't see the SMG anywhere.
96. (typed) Ohhh. I see now. Yea, that's a little buried.
97. (typed) But I can see how you might have trouble fitting it on the roof card.
98. (typed) Cool. I don't know what happened with the AD. Mostly it's showing arrows. It even went back to arrows. But I briefly saw the AD.
99. (typed) How do I get to a taller tower?
100. (typed) CONTINUE: SHORT, FLOOR 7 the "SHORT" is confusing. What would we call them instead?
101. (typed) Sounds good. (to: rename the heights Low-rise / High-rise / Skyscraper, and Continue: floor 7 of 25)
102. (typed) Then publish no-confirm.
103. (typed) Once you've fixed all the pending things
104. (typed) When it says "EVERYTING YOU SAW IS IN THE MAP NOW" it only shows where you ended up. I feel like that should probably scroll up to the roof so you can see the whole map so far and the text should say RETURN TO THE ROOF or something, maybe instead of THE NEXT ONE GOES IN KNOWING.
105. (typed) The SWAP button is good but the text is hard to read
106. (typed) /gamegen:gamegen --fix all
   - #3: Newcomer's hero card shows their hero type's job, not their own (https://github.com/zeveck/down-with-the-dead/issues/3)
   - #2: A reason to reach the street: a voice on the radio and a getaway to fix (https://github.com/zeveck/down-with-the-dead/issues/2)
107. (typed, about who the voice is) I don't love Vera the cabbie as the voice. I feel more like the voice of the resistance. Hrm.
108. (typed) Possibly, if you get more parts, she can save more people. YOU can get out on foot, sure, but you can save more people and make a bigger difference with more vehicles?
109. (typed, approving #2 as discussed: a pirate radio DJ as the voice of the resistance, a convoy that grows with each vehicle fixed, people saved as the tally, on foot still a win; about $8-12 of a fresh $20) Proceed then publish.
110. (typed) Mama Static isn't a great name. something cooler.
111. (typed) Hrm. Kilowatt and Deadline. What would their lines be?
112. (typed, about the reveal line) this is alittle too mechanical / AI and not game enoughy
113. (typed, choosing the "caller on line one" reveal) I like 1. a lot We need all her lines to feel like they go with that. re-recording to get great lines is fine. We'll use Kilowatt.
114. (typed) /gamegen:gamegen --fix all But you can hold individual issues to ask me about if anything is unclear.
   - #4: Sliding crouch (https://github.com/zeveck/down-with-the-dead/issues/4)
   - #5: Some people's faces are cut off (https://github.com/zeveck/down-with-the-dead/issues/5)
   - #6: Leaf blower (https://github.com/zeveck/down-with-the-dead/issues/6)
   - #7: Map confusing (https://github.com/zeveck/down-with-the-dead/issues/7)
   - #8: Items respawn too often (https://github.com/zeveck/down-with-the-dead/issues/8)
   - #9: Snacks (https://github.com/zeveck/down-with-the-dead/issues/9)
   - #10: Gun shots look wrong from the vent (https://github.com/zeveck/down-with-the-dead/issues/10)
   - #11: Snacks (https://github.com/zeveck/down-with-the-dead/issues/11)
   - #12: Running zombies get "too close" (https://github.com/zeveck/down-with-the-dead/issues/12)
   - #13: Workshop (https://github.com/zeveck/down-with-the-dead/issues/13)
   - #14: Explosive barrels should respawn (https://github.com/zeveck/down-with-the-dead/issues/14)
   - #15: Overload (https://github.com/zeveck/down-with-the-dead/issues/15)
   - #16: Van between lives (https://github.com/zeveck/down-with-the-dead/issues/16)
   - #17: Elevator shafts shouldn't hurt you (https://github.com/zeveck/down-with-the-dead/issues/17)
   - #18: NickNick (https://github.com/zeveck/down-with-the-dead/issues/18)
   - #19: Vesper: remove the UV lamps; her weakness becomes no healing from snacks and medkits (https://github.com/zeveck/down-with-the-dead/issues/19)
   - #20: Dead zombies lie as their standing sprite turned 90° — looks wrong, worst for crawlers and big ones (https://github.com/zeveck/down-with-the-dead/issues/20)
115. (typed, about #8: "did you see items reappear while the same survivor went back and forth?") I thought I observed #2. If it seems I'm mistaken, check, and if so you can close this for now. / I meant, your 2 to #8.
116. (typed) Who is Patch?
117. (typed) Why does the paramedic have a nail gun / nail spray?
118. (typed) I like the Defibrillator idea, but how good is it? what's the "arc of electricity" called as a gun? Hacked Defibrillator?
119. (typed, approving "Hacked defibrillator + Code Blue" for Patch) Do it and publish
120. (typed) This game has the longer/slowest loading bar of any of my games except CPP, yet it's 2d, so why the really long loading?
121. (typed) "A sound that isn't ready yet is skipped or uses the game's built-in stand-in sound, which already exists." this is not acceptable, but it feels like we should be able to lazy load sounds reliably?
122. (typed) Downloading it all twice is confusing. "The offline download waits until the game is on screen, and stops refetching what the page already loaded." probably makes sense?
123. (typed) Will the overall effect be a faster game start and the rest seems the same? what might users notice?
124. (typed, approving the loading fix and publishing) Yes.
125. (typed) Is this double download bug particular to Down or is it common / a problem with how gamegen sets things up?
126. (typed, approving filing a gamegen issue about the offline download once this game's fix is proven) Yes.
127. (typed, approving the gamegen issue about the offline copy) yes file that
128. (typed) Let's fix all the Clear ones. [...] /gamegen --fix #ISSUES for the appropriate issues? / Proceed and publish each game when done. (here: #21, #22 and #24; #23 and #25 wait for the owner)
   - #24: Gray box around the grenade (https://github.com/zeveck/down-with-the-dead/issues/24)
   - #21: The same weapon turns up again and again on a floor (https://github.com/zeveck/down-with-the-dead/issues/21), with the owner's decision: towers already being played keep the weapons they have; the new placement is for newly generated towers
   - #22: Radio tips should be worth hearing: survivors, keys, never the room you're in (https://github.com/zeveck/down-with-the-dead/issues/22)
129. (typed, 2026-12-27) consider, plan, address, check, and land the [...] down with the dead [...] issues. / I'm not trying to get involved in giving specific feedback on each weapon mod. I want cool/useful weapons. when they're not, I want to call out what doesn't work and have us try something else. if the new extinguisher feels cool enough, great, if not, replace it entirely with something more interesting. (here: #23 and #25; designs left to us)
   - #23: Fire extinguisher (https://github.com/zeveck/down-with-the-dead/issues/23)
   - #25: See through open doors, and listening shows outlines of the zombies next door (https://github.com/zeveck/down-with-the-dead/issues/25)

## Settings

- Platform: both (desktop and phones)
- Target: web
- 3D: no
- Scope: large (judged from the request: procedural tower up to 100 floors, roguelike runs, a crew of distinct characters, secret characters, between-run unlocks)
- Budget: $70 ($50, +$10 by request 12 for the Sound Check, +$10 by request 14 for another fun and polish pass)
- Design review rounds: 2
- Plan only: was yes; now building (--continue, 2026-11-27)
- Publish: yes, at the end, no confirmation (--no-confirm); safety stops still apply
- Share design: page
- Art sheet: yes (made once the art is ready, i.e. during --continue)
- Gamepad: yes
- Controls: changeable (request 28: two canned keyboard layouts + a Controls screen to remap)
- Saves: 3
- Feedback: on
- Making-of: on (from .env)
- Plans page: yes (approved)
- Name: Down With the Dead (renamed from the working name Black Box Tower; Dead Drop rejected for clashing with DeadDrop on Steam and Dead Drop Studios)
- Gallery: zeveck/synapticnoise (from .env); domain synapticnoise.com
- ElevenLabs tier: creator
- Credit: game idea by Derek Z, with contributions from Dennis C, Sera G and Rich C (request 13; replaces the GAMEGEN_CREDIT default "Rich Conlan" everywhere: in-game credits, README, publishing)
- Available: openai (imagegen2, anim8gen), gemini (nanogen), elevenlabs (audiogen), node, python3+Pillow, playwright-cli. Plugins up to date.
- Cameo note: the person asked for a nod to a specific film character and his catchphrase; gamegen makes only original characters, so it's an original homage (no real name, actor likeness, or exact catchphrase).

## Open questions

- **Music direction:** re-ask once the game is playable (see GAME_DESIGN.md, Audio direction, "Music: still to decide").

## Bug check (2026-11-27)

Full list in .gamegen/review/bugcheck/findings.md (L1, BH1–8, PO1–10, PT1–10). Must-fix: PT1 risen crew rise on the arrival stairs. Should-fix: Overload whine after pause, pause during death → 0-heart survivor, dropped presses in slow-mo, controller stuck on a key slot, Roof radio forgets last report, phone Settings/Title clipping, Overload text layering, Signal Lost overlap, door prompt width, "Show controls" naming, text past frames, focus rings, map label overlap, scorch dome, W tap back to the Roof, hint-strip layout switching, Overload missing in the strip, touch Overload hold feedback. Plus nice ones. Status: **all fixed** (person pre-approved), 2026-11-27, commits 6cf96fc..HEAD.

fixed:
- PT1 risen crew rise ≥48 px from stairs, lifts, shafts, grates and ways in (old saves: moved on entry); 1.2 s arrival grace with something awake within 64 px (6cf96fc)
- BH1 Overload whine stops on leaving play (081c5dd); BH2 no pause mid-death / scan / outro, old 0-heart saves load at half a heart (74a4226, 0d173e6); BH3 presses carry through hit-stop / slow-mo / scan (c775be8)
- PT5 W/↑ tap never goes back up: stairs up, Roof, lifts, escalators up need the 0.3 s hold, prompt "hold [W] Roof" (413de18); grates stay a tap (some are only reachable mid-jump)
- BH4 B tap cancels a key slot, BH8 Ctrl/Alt refused in the game's Controls screen (template unchanged) (157e31b); BH5 Roof report saved (fc29e22); BH6 phone Settings fit (8fbb90f)
- L1/PO1/PO2/PT-also words and bubbles on top of the blast, chain plate after the big word, Overload line during the charge, clean Signal Lost frame (6fe0183); BH7/PT8 pause Overload hold fills + whine (eb2f6d9)
- PO3 phone title (7d6fa96); PO4/PT3 door box (0ad6162); PT6 strip layout only from play presses (8600882); PO5/PT7 "Show controls" everywhere, How to play names, Overload kept in the strip (e0cad05); PO6/PT4 text in frames, PO7 focus ring (a652989); PO8 map labels (7d11115); PT2 scorch splash (ec71daa)
- PT9 wording (52d991a); PO9 Sound Check words (0cd219f); PO10 Controls scroll cue (62fdc8a), crew cards (b2c21eb), HTML loader + SPECIAL label (59d99ab); PT10 How to play, Tower Select, pause gap, Roof report 2x on phones; PT-also Roof tap-again (f97c26e)
- PO10 "↑ ROOF" sign: left as is: feature signs are the same on every device (place names); the control is in the prompt ("Hold: Roof" on touch, "hold [W] Roof" with keys)
- Proof: gen-check 1000 PASS, save-roundtrip PASS, an old-build save loads, 736 traversal cases replayed twice (0 failed), seed 555 floors 1-6 by real keys (design/solutions/route-run-fixes3-seed555-floors1-6.txt), screen tour at 1280×720, 844×390, 667×375 (+ portrait) clean

## Bug check 2 (2026-11-28)

After the Arsenal, new zombies and the way back. Full list in .gamegen/review/bugcheck2/findings.md (BH1–5, PO1–10 + small, PT1–9). Main: two supply farms (ride-up refills, Street horde re-entry), weapon loops after stairs, held movement blocked after boss card, boss dead zones, Middle Manager adds stuck behind the desk, bosses too short (~9 s), siege banner pile-ups, listen tag hidden, loadout icons cropped, "9¼" reads as junk, first-load jump, map spills on phones. Status: all fixed (pre-approved), 2026-11-28 (.gamegen/progress/fixes4.md).

- [x] BH1 ride-up refill farm: a floor refills at most once a life; a survivor back on the roof alive keeps the floors they walked (`rodeUp`, saved; old saves count floors 1..deepest) (1427687)
- [x] BH2 Street horde pay: once a tower (`hordeAttempt` on the Street's record) (1427687)
- [x] BH3 arsenal loops after stairs: fire let go and arsenal loops stopped on leaving and entering a floor (65e1050)
- [x] BH4 held movement after the boss card / hero card / stairs: only the skip presses are blocked (65e1050)
- [x] BH5 same boss drop twice: never repeats while another fits; `drops: 1` on new towers, old saves keep theirs (01099cd)
- [x] PT1 boss dead zones (Doorman, Maitre d', Santa) and the charge stalemate (0e11dce)
- [x] PT2 Middle Manager adds on the hero's side, stapler reaches the arena (0e11dce)
- [x] PT4 boss HP: Maitre d' 80, Manager 64 + desk, Santa 70, Doorman 110 (Specimen 48); mob soak 80/80 in 11–42 s (0e11dce)
- [x] PT6 other zombies put out of a sealing arena (0e11dce)
- [x] PO8 / PT9 map on phones (death label, key fits, Boss/Elite rows, bosses drawn as bosses) (0e816ca)
- [x] PT8 / PO-small boss card "BOSS HP", touch Map/Pause hidden during cards (0e816ca, 9f51201)
- [x] PT-also siege drums 96+ px from ways in; boss taunts (0e816ca)
- [x] PO1 siege start, PO2 siege lifted, PO3 listen tag, PO7 whole supplies, PO10 street signs, PT3 prompt/quip, PT5 hint strip Overload, PT7 OWN GUN box, signs with keycaps (243cc05)
- [x] PO4 loadout icons, PO5 first load, PO6 How to play touch, PO9 the way back box, PO-small wording / Workshop names / Sound Check tabs (9f51201)

## Phases

- [x] 1 Brief: BRIEF.md written (checklist of 21 asks)
- [x] 2 Design: GAME_DESIGN.md v1, large scope, est. ~$48 of $50
- [x] 3 Design review (2 rounds): round 1 (29 findings) and round 2 (22) refined; converged, nothing open. Overload + upgrades added by the person. Est. ~$39 of $50.
- [x] Mockups: all 8 heroes, 6 zombies, risen, Nick portrait, lineup, 5 zone cutaways, roof-hub; $1.92 (design/mockups/)
- [x] Design page on the plans site (approved): https://synapticnoise.com/plans/down-with-the-dead/ (card on https://synapticnoise.com/plans/, status Planned). Design shared there instead of claude.ai, per plans.md. Music discussion section added.
- [x] 4 Art, animation and audio: characters $10.10, scenery/UI $2.61, audio $15.56 (flat rate; ≈$4.20 real credits); total with mockups $30.19 of $50. Art sheet: https://synapticnoise.com/plans/down-with-the-dead/art/ (links to the live game's files since publishing; rebuild with .gamegen/art-sheet/stage.py + art-sheet-patched.py). Sound Check art $0.33 (budget now $60).
- [x] 5 Build (milestones: core, art+sound, content, whole game, polish): milestone 1 done (plays start to finish with shapes; gen-check passes 5,000 seeds × 3 heights; handoff .gamegen/handoff/m1.md). Milestone 2 (art + sound in) done (handoff .gamegen/handoff/m2.md); 44 ordinary room templates + pinned/set-piece rooms (b0d8282). Milestone 3 (all content; gen-check proves keys before doors, atriums, trap switches; save round-trip test) and 4 (all screens, Sound Check with 115 pads, 3 slots, Workshop, controller, feedback, PWA) done; handoffs m3.md, m4.md. Milestone 5 (polish + juice: 44 px phone taps, hidden rooms, breach ceiling holes, rain/flicker/room-clear slow-mo, brute/screamer tuned) done; handoff m5.md. Game folder is a git repo (local only).
- [x] 6 Play-test: full Short tower won by real input in one session (5 lives, seed 555); 402 traversal files replay twice; gen-check fails on any untraversed edge; every zone, set piece, secret hero, landing rides; every screen at 3 sizes; 9 bugs fixed (handoff playtest.md)
- [x] 6b Fun and polish pass (request 14): hero shot each life, kill chains, fairer brutes, siege drama, Street Doors outro, livelier Roof, open polish items; 2 new stings ($0.24); total $30.95 of $70. after the play-test, a fresh-eyes pass on what would make it more fun and more polished, with new art/sound where it helps (budget room ~$39)
- [x] 7 Final review: round 1 found 18 (1 must-fix: storage-full warning), all fixed (a8fb1c7..6d1ae08; map icons per kind, phone zoom 1.25× and low button row, teaching sleepers wake only on noise). Round 2 (playtester, bug hunter) found no must-fix; its should-fixes (bullets through closed doors, first-death tip, phone zoom side effects) fixed.
- [x] 8 Polish pass: fresh reviewer, every screen × 3 sizes; 0 flashes, clean scanner; 10 findings + small ones all fixed (15 commits ending 3f41661); proofs pass
- [x] 9 Wrap up + publish: README (making-of), social card, Pages workflow; published 2026-11-27 at https://downwiththedead.synapticnoise.com/ (repo zeveck/down-with-the-dead, public; DNS added at GoDaddy; HTTPS on); in the synapticnoise.com gallery (top); plans card Published; Report a bug live (labels added). + share design (page, $20 mockups) + plans card
- [ ] Stop (plan only). Build with /gamegen --continue
- [x] Change (request 74): Install no longer on the title (it's in Settings > App, with the iPhone/iPad Share hint); the title keeps only the Update ready: Restart toast. Checked at 1280x720, 390x844 and 844x390 with an install offer and a waiting update faked: title shows New Game, Settings and the toast only; Settings > App shows Install app and the update; no console errors. Published 2026-11-29.
- [x] Published 2026-11-28: the title without Install, and pages.yml split into build and deploy jobs (gamegen 2026.11.28's template, keeping this game's BUILT stamp). Deploy 76730d2 passed first try (build ✓, deploy ✓); live game checked at 1280x720, 390x844 and 844x390: title shows no Install even when offered, Update toast still appears, Settings > App has Install app; no errors.
- [x] Change (requests 76-82), 2026-11-28: a mix early, not a pile. Floor 1 a calm start; floors 2-5 always a weapon to find, a hidden room (first towers: by floor 8, since 1-3 and 5 are tutorial/party/landing) and a rescue or Nick; rescues off floors 1-2, Nick floor 4+, rescues never on neighbouring floors and 3+ apart where blocks allow (Nick's block has no other rescue); trap switch 36 px out where clear (~86%), needed switches on a hazard plate with a glow. No compat layer (by request): every tower's layout changes. Proof: gen-check 1000/height PASS (fingerprint baselines re-written on purpose), 740/740 traversals re-found (find-traversals now tries another instance) and replayed twice in the browser, balance/save-roundtrip/newcomer/respawn/arsenal-soak PASS, floors 1-6 of seed 555 by real keys on life 1. Switch looked at in game.
- [x] Change (requests 83-105), 2026-11-28: lockdowns drawn as a side-on steel bulkhead slammed down from a ceiling housing (trap doors and mid-room alarm lockdowns); found weapons 30 px clear of doors and drawn last on a warm pillar of light with a tier-coloured floor glow; blast-flung bodies stop at closed doors/lockdowns/walls (fx.corpseWall, ahead only); cameras pop a 4.5 s CCTV panel of the floors revealed + a 5 s toast; buying an alternate equips it; Roof panel weapon row has a gold SWAP chip; crew card reads Carrying / Switch to; no TAP AGAIN on portraits; heights renamed Low-rise / High-rise / Skyscraper, Continue: floor N of H; Roof radio monitor scrolls (wheel/drag) and a tap opens the Map; a mini map with the Map key under the floor readout in play (click opens the Map). Proof: gen-check 1000/height PASS (mobs baseline re-written: weapon spots moved), balance and arsenal-soak PASS, floors 1-4 seed 555 by real keys, each change looked at in game (bulkhead, alarm lockdown, weapon glow, CCTV, roof SWAP on desktop and phone, crew card, Tower Select, Continue, Load, mini map click); bodies tested against a lockdown from both sides. Not reproduced: the brief A/D hint flash after the elevator.
- [x] Change (request 104): the first-death map starts on the death floor, then after 1.2 s glides up to the roof (a floor every 0.07 s), its tip panel kept off the roof's floors; second line now "Next: back to the Roof to send someone else." Checked: death on floor 14, map top 13 -> 1, a key goes to the Roof, no errors. Published 2026-11-29.
- [x] Change (request 105): the Roof's SWAP chip is steady gold with crisp dark letters (no outline) and a pulsing rim; checked at 1280x720 and 844x390. Published 2026-11-29.
- [x] Fix #3 (request 106), 2026-12-04: a newcomer's hero card and crew card show their own job (Dot: Switchboard operator), no job on a reserve name (the persona only lends its voice); heroes unchanged. `jobOf` in newcomers.js. Proof (text only): newcomer-check PASS (new job cases), save-roundtrip PASS, hero card and crew card looked at for Dot / a reserve name / Mags at 1280x720 and the hero card at 844x390, no console errors; fresh reviewer found nothing. Not published yet.
- [x] Fix #2 (requests 106-113), 2026-12-04: the getaway. Kilowatt, a pirate-radio DJ ("Radio Free Downtown"), waits at the street building a convoy; vehicle parts hidden per tower (Low-rise: ambulance + ice-cream van, 1 part each; High-rise 5 parts, Skyscraper 9, all three vehicles), walk over to take, kept on a risen body, stowed at any relay landing's elevator hatch; a finished vehicle adds its seats (6 / 10 / 40) and pays +15; reception radios (Tune in) tip the nearest part; sensors, Overload and cameras put parts on the map; her ON AIR strip and 38 lines; the Convoy board replaces Tower stats on the Roof (stats are its second page); a convoy scene before the win stats with a People out of the city tally kept per slot and each height's best on Tower Select; a Radio tab in Sound Check; How to play teaches it; the Street doors take a hold while a vehicle is short; one drop rule for every death drop; a body never rises behind a locked or hidden door. Towers begun before it (no `parts` flag) have no parts and leave in her van. Design review 1 round (30 findings, 1 must-fix: drops past walls), final review (playtester + bug hunter: no must-fix, 17 fixes), polish pass (13 fixes). Art $1.01, sound $3.60: **$4.61 of this change's $20** (design/ASSETS.md).
  - Proof (it changes how the whole game plays, so everything): gen-check 1000 seeds per height PASS with both fingerprint baselines untouched; parts-check 11162 checks 0 failed (incl. the drop soak); save-roundtrip, newcomer, respawn, arsenal-soak, mob-soak, drum-check, balance (parts found 60% and 100%) PASS; 406 traversal files / 740 cases replayed twice in the browser, 0 failed (design/solutions/replay-log-getaway.txt); a whole Low-rise by real keys from New Game to the stats, seed 555, 3 lives, 2 of 2 vehicles, 19 people out (design/solutions/route-run-getaway-seed555-WON.txt); the door hold checked by real keys (a tap stays, a hold leaves); tour of every new screen at 1280x720, 844x390 touch, 667x375 touch: 0 console errors, 0 scanner findings.
  - Not checked: nobody has listened to the audio (levels, lengths and pitch were measured; the words were not verified by ear). A physical controller wasn't tried on the new screens.
  - Handoffs: .gamegen/handoff/getaway-a.md, getaway-b.md, getaway-art.md, getaway-audio.md.
- [x] Published 2026-12-04 (requests 106-113: #3 and #2): d5798bf pushed, deploy passed first try; live game checked at 1280x720 and 844x390 (title, Roof with Kilowatt's fragment, Convoy board), new files load, no console errors; issues #2 and #3 closed by the push. GitHub preview image is set. Gallery card unchanged (same title, tagline and picture).
- [x] Fix all (requests 114-115), 2026-12-06: #8 not reproduced (same-survivor check over 12 routes, 4,320 checks) and closed with a note, as allowed; #4-#7, #9-#20 fixed, one commit each (4b6511c..7e8a928): crouch-walk, whole faces, nail gun for the leaf blower and no weapon pile-ups, map you-are-here and elevator icons, Roof vending machine (5 supplies a half heart), vent shots + ambushers, snacks about one a floor (every snack counts), runners half a heart and back off, Workshop says whose weapon, drums back every visit + grenades (G / . / d-pad up / touch button), Overload first-time warning, no Convoy board between lives (stow card), shaft drops safe, secret heroes met once, Vesper: UV lamps removed and no healing from snacks/medkits, lying-dead frames. Review: playtester (Sonnet) + bug hunter, 12 fixes (33dad1b, f999289, 6c8f790); polish pass (Sonnet), 11 fixes (88bf3e8, ca18deb) + nail gun redrawn (4a94c72). Old in-progress towers: saves get genV 2; older ones restore with room ids clamped (no compat layer beyond that). Art/sound $5.01 of $20 (ASSETS.md).
  - Proof: gen-check 1000 seeds per height PASS (fingerprint baselines re-written deliberately for #11/#19/#6), save-roundtrip, parts-check 11162/0, newcomer, respawn, arsenal-soak, mob-soak 13094/0, drum-check, balance PASS; traversals re-found for the regenerated towers (724 cases, uv-lab gone) and replayed twice in the browser, 0 failed (replay-log-fixall.txt); a Low-rise won by real keys, seed 555, 4 lives, 14.0 min, 1 of 2 vehicles, 8 people (route-run-fixall-seed555-WON.txt); tours at 1280x720, 844x390 and 667x375 touch, 0 console errors.
  - Not checked: audio by ear; a physical controller; a boss's lying body in play (frames checked on a contact sheet).
- [x] Published 2026-12-06 (requests 114-115): 2b1d35a pushed, deploy passed; live title and Roof checked at 1280x720 and 667x375, no errors (GitHub Pages briefly answered 429 to rapid reloads; cleared after ~10 min). Issues #4-#20 closed (#8 by hand, not reproduced). Art sheet and design page on the plans site updated (gallery 36a6c27).
- [x] Change (requests 116-119), 2026-12-06: Patch's kit is the Hacked defibrillator (jolt to the nearest zombie in a reach box 100 px ahead, ±45 px; 1.5 dmg every 0.3 s; a short "jolted" hold, no damage doubling, bosses a flash) and Code Blue (a 70 px shock ring both sides, 2.5 dmg every 0.8 s, knockback 90); paddles drawn in code over her bare frames; two icons and two sounds $0.64. Design review 1 round (Sonnet; 2 must-fix: level-only aim couldn't reach the ceiling boss, stun doubled damage and locked). Commits a6b2caf, 634c209, 863a0c9.
  - Proof: mob-soak 13114/0 (Patch beats all 5 bosses with each weapon); balance, gen-check 1000, save-roundtrip, parts-check, newcomer, respawn, arsenal-soak, drum-check PASS; 724 traversal cases replayed twice, 0 failed (replay-log-patch.txt); a Low-rise won by real keys with an all-Patch crew (Patch + 4 Patch-type newcomers), seed 555, 5 lives, 2 of 2 vehicles, 18 people (route-run-patch-seed555-WON.txt; the crew was set by one startTower call, then real input). Not covered in the tower run: Code Blue (only in mob-soak and the builder's browser check). Sounds not heard by ear.
- [x] Change (requests 120-126), 2026-12-07: faster start. Sounds load by screen: the bar waits for pictures + UI clicks only; the title holds its "Press any key" until its music is ready (browsers can't play before that press anyway); New Game/Continue wait for the Roof's sounds; each floor waits for the sent survivor's kit + what that floor can hold; the rest streams in the background in need order, one decode at a time. No sound ever plays late, skipped or as a stand-in (a dev-only not-loaded log stayed empty in every throttled play-through). The offline copy registers once the game is on screen, reuses the page's downloads, and updates fetch only changed files (conditional requests; the Pages workflow now dates files by their last commit so ETags stay stable). Commits c918daf, 9057d72, e88f94e, 7299997, 48d117b. A real bug found on the way (a waiting Roof could open with a stale line) fixed.
  - Measured at 1.6 Mbps / 150 ms, CPU 4x: first visit title 103.7 s / 20.5 MB -> 25.2 s / 2.6 MB ("Press any key" at 35.9 s); repeat visit 3.6 s -> 2.8 s; Roof 0.9 s; floor 1 waits ~10 s only if sent within seconds on that slow link (zone-1 music, 1.9 MB). Update test: only sw.js + the changed file downloaded (1,521 x 304); failed install leaves no cache; offline play works. Node tests pass.
  - Updates: the first version (file dating) didn't work on GitHub Pages, which stamps every file with the deploy time; replaced by content hashes stamped into sw.js (090b1dd): an update copies unchanged files from the old offline copy and downloads only changed ones. The first update after 090b1dd refetches everything once (older copies have no hash list). Checked live: a second deploy's update installed in 0.7 s with all 1,523 entries (05cdf5d).
- [x] Filed gamegen issue https://github.com/zeveck/gamegen/issues/62 (offline copy: double download on first visit, full download on every update; proposal from this game's fix), 2026-12-08.
- [x] Fix #24 (request 128), 2026-12-20: no box behind a thrown grenade; a pale 1 px outline that follows its shape and turns with it instead, and on the room's floor it stands on the floor rather than sinking 8 px into it. Found while checking the other places: a grenade lying on the floor (dropped, or a fourth from a crate) was drawn as a vault key; it has its own picture now, with the same outline. The Workshop icon and the touch button were fine. Art only: looked at in flight and at rest in light rooms (lab, cellar, server room) and unlit ones, at 1280x720 and 844x390, before and after (design/screenshots/grenade-*.png).
- [x] Fix #21 (request 128), 2026-12-20: no found weapon twice on a floor, every source counted, and none again within 3 floors as far as the pool allows. A last pass over the finished tower changes which weapon a spot holds, never where the spots are; the bonus roll steers round what's on the floors near it, dropped weapons included. Saved towers keep theirs (no `arms` flag).
  - Proof: gen-check 1000 seeds per height PASS: 0 of 175,000 floors with a repeat (before, same seeds to 300: 648 of 52,500); floors with weapons sharing one with the armed floor above 15-18% -> 0.1% or less, with any of the 3 above 24-26% -> under 1%. 900 towers rebuilt as saved before it match that build weapon for weapon, bonus rolls included (tools/fixtures/pre-variety-weapons.json, written by 203f398), with every room, part, radio and weapon spot the same in old and new towers, so the recorded room crossings still hold and weren't replayed. save-roundtrip: 4 saves that build wrote, 200 floors, nothing changed; one (the issue's seed 23782) also loaded through Continue in the browser. arsenal-soak, mob-soak, drum-check, newcomer-check, respawn-check, parts-check, balance PASS.
- [x] Fix #22 (request 128), 2026-12-20: a reception radio tips the most useful thing the crew doesn't know: a survivor, a key or a vehicle part, or a rare weapon or hidden room close below; never its own room, never anything seen, marked, taken or dealt with. The toast leads with the prize, then the way there ("Survivor trapped on floor 14, two rooms left of the stairs"), never a room's name; the room is outlined on the map with the thing's icon until it's seen, and flashes the first time the map opens. Nothing worth a tip: +3 supplies as before; Kilowatt's "every last piece" lines only when that's true. Her two tip lines and the How to play card ("Radios give tips") fit any tip, so nothing was recorded. Saves from before load with no tips (what was on the map stays).
  - Proof: tips-check (new) 25,853 checks PASS over 720 towers-in-progress (60 seeds a height, 4 points in a run, all 5 sensor marks): 2,006 tips, none to the radio's own room or anything known; half within 2 floors, 9 in 10 within 9. parts-check, save-roundtrip (with 4 real saves from before) PASS. One tip of each kind by a real press (W, or a tap on Use) and the map after it at 1280x720 and 844x390: text scanner clean, no console errors (design/screenshots/tip-*.png). The route bot (Node) won a Low-rise with both vehicles, seed 555.
- Published (#21, #22, #24): live by 2026-12-27.
- [x] Change (2026-12-27): "Report a bug" files reports itself through the shared report server, with the screenshot, Speak and the controller in the form; gamegen's current report.js and gh-feedback 2026.12.27. The controller followed is the one in use, not the first listed. Holding Create for a second reports a bug. A tap still opens and closes the map, now as it's let go; anything else a player puts on Create, and the map on any other button, acts as before. Checked with feedback-check.cjs and by hand with a pretend controller.
- [x] Fix #23 (request 129), 2026-12-27: the fire extinguisher is worth finding. A thick white jet sends the crowd skidding backwards into each other, and foam lies slick on the floor: they bowl each other over (1 damage a crash, 1 a fall, 2 against a wall), lie flat 2.4 s covered in foam, open to anyone's takedown (PILE-UP! at three, STRIKE! at six); brutes and bosses only stagger. It holds 3 s, not 5, so the finish comes round: the empty canister flies off by itself, bounces down the hall flooring what it meets, and bursts in foam. No new art or sound was bought.
  - Proof: arsenal-soak (new checks: three crowds, every kind; the canister; nobody slides through the hero), mob-soak, save-roundtrip, drum-check, newcomer-check, tips-check, gen-check 400 seeds a height PASS. A bot facing ten zombies clears them in 7.9 s unhurt (before: 20 s, half a heart lost). Seen at 1280x720 and 844x390, no console errors. An independent player tried it beside four other found weapons: keep it, with a bolder spray, foam on the zombies and a smaller tank, all done.
  - Not checked: nobody has listened to it; a real phone.
- [x] Fix #25 (request 129), 2026-12-27: you see through open doors. An eased door folds back to its frame and the rooms show through it, and through a kicked-in door, an open vault and a broken wall. When the room beyond is dark its zombies show from next door in greys: that happens behind doors kicked in earlier once the room has refilled, and at arches. A listen sends a pulse through the room and leaves each zombie's outline where it was heard, red awake and cyan asleep, for about 2.4 s; Quiet is the pulse alone. The count stays on the door and the map. The Mk II's shapes, nearly invisible on most walls, are now slate blue, walk, and slump if they sleep. Floor 2's sign ("Red = awake: kick") and How to play's Listen card show it.
  - Proof: listen-check (new): 304 listens leave outlines exactly where each zombie stood, wake, turn and move nobody on the floor, and open doorways onto dark refilled rooms do turn up in play. arsenal-soak, mob-soak, save-roundtrip, respawn-check, drum-check, newcomer-check, tips-check, gen-check 100 seeds a height PASS (floor 2's sign is compared under its old words). Seen in all five zones at 1280x720 and 844x390, listening by touch, no console errors (design/screenshots/doors-*.png).
  - Not checked: a real phone or controller; a listen during a live siege.
