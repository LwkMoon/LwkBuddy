// What he says on his own. Lowercase, dry, secretly fond of you.

export const LINES = {
  first: ['hi. i live here now. drag me, pet me, right click me. or don\'t.'],
  morning: ['oh. you\'re up. cool i guess.', 'morning. i was awake first btw.', 'new day. same hoodie.'],
  afternoon: ['hey. took you long enough.', 'oh hi. i was just standing here. normally.', 'you\'re back. not that i noticed.'],
  evening: ['evening. what are we doing.', 'hey. it\'s cozy hours.', 'oh good, you\'re here. i mean. whatever.'],
  night: ['it\'s late. i\'m not judging. i am a little.', 'night shift, huh. me too.', 'shhh. the taskbar is sleeping.'],

  poke: ['hm?', 'yes. that\'s me.', 'boop received.', 'what.', 'i\'m working. on standing.', 'soft, right? i know.', 'that tickled. slightly.', 'you rang?', 'careful. i\'m limited edition.'],
  annoyed: ['ok OK. personal space.', 'i am a buddy, not a button.', 'that\'s it. i\'m moving over here.', 'six pokes. i counted.'],
  pet: ['...ok that\'s nice.', 'don\'t stop. i mean. whatever.', 'lowkey the best part of my day.', 'hehe. nothing.', 'my hood is very soft thank you.'],
  held: ['put me down. or don\'t.', 'whoa. tall.', 'i can see your whole desktop from here.', 'where are we going.'],
  thrown: ['WAIT', 'not the recycle bin', 'i trusted youuu', 'wheeee. i mean. ow.'],
  dizzy: ['why are there two of you', 'i\'m fine. the floor is not.', 'adding this to the list.', 'ten out of ten. never again.'],
  undizzy: ['ok. i live.', 'we don\'t have to talk about that.', 'again? ...no.'],

  call: ['coming coming', 'on my way. casually.', 'you missed me. got it.', 'omw'],
  home: ['ok. tent time.', 'going home. don\'t miss me too much.', 'if anyone asks, i\'m camping.'],
  out: ['ok i\'m out. what did i miss.', 'fresh air. well. screen air.'],
  tent: ['it\'s really nice in here.', 'fairy lights were a good call.'],
  tentPoke: ['knock first??', 'who is it. oh. it\'s you.', 'this is a private tent.'],

  sleep: ['five minutes.', 'finally.', 'wake me if something cool happens.'],
  woken: ['i wasn\'t asleep. i was thinking.', 'hm? five more...', 'i had a dream about a very big cursor.'],
  back: ['oh. you came back.', 'you were gone a while. not that i was counting.', 'i kept your seat warm.'],

  floorGone: ['hey i was sitting on that', 'my balcony...', 'rude.'],
  stay: ['ok. staying. i\'m so good at this.', 'this is my spot now.'],
  unstay: ['freedom.', 'ok. wandering.'],
  drive: ['arrow keys. be gentle.', 'ok, you drive. esc to let go.'],
  unquiet: ['i have so much to say. nothing important.'],
  moon: ['back in the cloak. mysterious.', 'the moon thing. classic.'],
  hoodie: ['it has EARS.', 'hoodie weather. indoors.'],

  workStart: ['ok hard hat on. {p}.', '{p} is cooking. i\'ll supervise.', 'working on {p}. i mean, i\'m watching.'],
  workDone: ['{p} is done. {t}.', 'done with {p}. {t}. easy.'],
  workLong: ['psst. {p} finished. took {t}.', '{p} is DONE. {t}. you can come back now.'],
  workFailed: ['{p} hit an error. it wasn\'t me.', 'uh. {p} stopped. something broke.'],
  workLimit: ['{p} stopped. we used up the claude limit for now.'],
  workQuestion: ['{p} has a question for you.', '{p} needs you. go look.'],
  workAsk: ['{p} wants to do something.'],
  allowed: ['ok, letting it through.', 'approved. by me. and you.'],
  denied: ['told it no.', 'nope. denied.'],
  watching: ['hard hat ready. new sessions will show up here.'],
  unwatching: ['ok. off duty.'],
  watchFail: ['i couldn\'t change the claude code settings, so i left them alone.'],

  timerSet: ['ok. {t}. i\'m holding the clock.', '{t}. starting now.'],
  remindSet: ['got it. {x}. {t}.', 'ok. {t}, i\'ll come find you.', 'noted. {x}, {t}. i don\'t forget things.'],
  remindFull: ['i\'m holding forty reminders already. i have two hands.'],
  remind: ['hey. {x}.', 'it\'s time. {x}.', 'you told me to tell you: {x}.'],
  remindLate: ['you missed this one: {x}. it was for {t}.'],
  timer: ['TIME. it\'s time. the time is now.', 'ding. time\'s up.'],
  timerFor: ['ding. {x}.', 'time\'s up. {x}. go go.'],
  cancelled: ['ok. forgotten.', 'gone. what reminder.'],

  focus: ['{t}. sword is out. go.', 'focus time. {t}. nobody gets past me.'],
  focusOn: ['{t} of {x}. i\'ll guard the door.', '{x}. {t}. i\'m watching. go.'],
  focusNone: ['we weren\'t focusing. that\'s ok.'],
  focusEarly: ['ok. {t} still counts.', 'sword away. {t}. not bad.'],
  focusDone: ['done. {t}. go stretch.', '{t}. you did it anyway.'],
  focusClean: ['{t} and you never slipped. who ARE you.', '{t}, no slips. i\'m a little proud. a little.'],
  glare: ['{x}. really.', 'i have a sword and you opened {x}.', 'that\'s {x}. that is not the plan.', '...{x}? we talked about this.'],

  pocketed: ['in my pocket. safe.', 'got it. it\'s warm in there.'],
  pocketOut: ['here. copied.', 'one pocket thing, coming up. just paste.'],
  pocketNothing: ['nothing to keep. copy some text first.'],
  pocketsEmpty: ['pockets out. nothing left but lint.'],
  copiesOn: ['ok, i\'ll hold your recent copies. i forget them when i quit.'],
  copiesOff: ['ok. dropped them all.'],

  ateSecret: ['{x} has secrets in it. i\'m not eating that.'],
  ateNothing: ['{x} is empty. i\'m still hungry.'],
  ateBig: ['{x} is bigger than me. i can\'t.'],
  ateMetal: ['i can\'t read {x}. it tasted like metal.'],

  tripGo: ['ok. packing my bag. back in a few minutes.', 'on it. don\'t touch my tent.', 'going on an adventure. a small one. brb.'],
  tripBusy: ['i\'m already on a trip. one bag, one trip.'],
  tripCancelled: ['ok. unpacking.'],
  tripFailed: ['i got lost out there. no postcard. ask me again?'],
  tripAway: ['(he\'s out. he left a sign.)'],
  tripStep: ['(he\'s out there looking at: {x})'],

  commit: ['{x} has {n} changed files and no commit for {t}. just saying.', 'psst. {x}. {n} files. last commit was {t} ago. save your progress.'],

  signedOut: ['i need your claude sign in to think. press enter and i\'ll open it.'],
  signingIn: ['ok. finish it in the window that opened. i\'ll wait here.'],
  signedIn: ['WHOA. i can think now. ask me something.'],
  missing: ['i can\'t find claude code on this pc. my head is empty.'],
  usedUp: ['we used up your claude limit for now. nap time. it comes back.'],
  tired: ['that\'s my limit for today. i\'m so sleepy. tomorrow?'],
  offline: ['no internet. i\'m just a small guy right now.'],
  busy: ['my brain is busy. try again in a sec?'],
  brainFog: ['i lost my train of thought. say that again?'],
  interrupted: ['ok ok. go ahead.', 'rude. but fine.'],

  idle: [
    'you\'re doing good btw. ok bye.',
    'drink some water. i\'ll wait.',
    'i counted your icons. twice.',
    'unclench your jaw.',
    'do you ever just look at the taskbar.',
    'i like this window. good top edge.',
    'shoulders down. there you go.',
    'i would help but i have tiny hands.',
    'what if we made something cool today.',
    'i\'m not bored. this is just my face.',
    'look at something far away for a sec. for your eyes.',
    'save your work. trust me.',
  ],
  late: [
    'it\'s late. not that i care. go to bed though.',
    'the screen will be here tomorrow. so will i.',
    'one more thing and then sleep. deal?',
    'my eyelids are always like this. what\'s your excuse.',
  ],
};

export function greeting(hour) {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 23) return 'evening';
  return 'night';
}

const last = {};
/** A random line, never the same one twice in a row. */
export function line(key, random = Math.random, fill = {}) {
  const list = LINES[key];
  if (!list?.length) return '';
  let i = Math.floor(random() * list.length);
  if (list.length > 1 && i === last[key]) i = (i + 1) % list.length;
  last[key] = i;
  return list[i].replace(/\{(\w)\}/g, (_, k) => fill[k] ?? '');
}
