#import "CornerVirtualDisplay.h"

#import <objc/message.h>

@implementation CornerVirtualDisplay {
    id _display;
}

- (BOOL)start {
    // A second applySettings: can leave the display stuck. Refuse it.
    if (_display != nil) return YES;

    Class descClass = NSClassFromString(@"CGVirtualDisplayDescriptor");
    Class modeClass = NSClassFromString(@"CGVirtualDisplayMode");
    Class settingsClass = NSClassFromString(@"CGVirtualDisplaySettings");
    Class displayClass = NSClassFromString(@"CGVirtualDisplay");
    if (descClass == Nil || modeClass == Nil || settingsClass == Nil || displayClass == Nil) return NO;

    id desc = [[descClass alloc] init];
    if (desc == nil) return NO;
    [desc setValue:@"Corner" forKey:@"name"];
    [desc setValue:@1920 forKey:@"maxPixelsWide"];
    [desc setValue:@1080 forKey:@"maxPixelsHigh"];
    [desc setValue:@(arc4random_uniform(1000000) + 1) forKey:@"serialNum"];
    [desc setValue:@0xC0A1 forKey:@"vendorID"];
    [desc setValue:@7 forKey:@"productID"];

    SEL setQueue = NSSelectorFromString(@"setDispatchQueue:");
    if ([desc respondsToSelector:setQueue]) {
        void (*send)(id, SEL, dispatch_queue_t) = (void (*)(id, SEL, dispatch_queue_t))objc_msgSend;
        send(desc, setQueue, dispatch_get_main_queue());
    }
    SEL setSize = NSSelectorFromString(@"setSizeInMillimeters:");
    if ([desc respondsToSelector:setSize]) {
        void (*send)(id, SEL, CGSize) = (void (*)(id, SEL, CGSize))objc_msgSend;
        send(desc, setSize, CGSizeMake(480, 270));
    }

    SEL initMode = NSSelectorFromString(@"initWithWidth:height:refreshRate:");
    id (*makeMode)(id, SEL, NSUInteger, NSUInteger, CGFloat) =
        (id (*)(id, SEL, NSUInteger, NSUInteger, CGFloat))objc_msgSend;
    id mode = makeMode([modeClass alloc], initMode, 1920, 1080, 60);
    if (mode == nil) return NO;

    id settings = [[settingsClass alloc] init];
    if (settings == nil) return NO;
    // 0 keeps 1920×1080 as points. 1 would turn it into a retina mode.
    [settings setValue:@0 forKey:@"hiDPI"];
    [settings setValue:@[mode] forKey:@"modes"];

    SEL initDisplay = NSSelectorFromString(@"initWithDescriptor:");
    id (*makeDisplay)(id, SEL, id) = (id (*)(id, SEL, id))objc_msgSend;
    id display = makeDisplay([displayClass alloc], initDisplay, desc);
    if (display == nil) return NO;

    SEL apply = NSSelectorFromString(@"applySettings:");
    BOOL (*sendApply)(id, SEL, id) = (BOOL (*)(id, SEL, id))objc_msgSend;
    if (!sendApply(display, apply, settings)) return NO;

    NSNumber *number = [display valueForKey:@"displayID"];
    CGDirectDisplayID ident = number.unsignedIntValue;
    if (ident == 0) return NO;
    _display = display;
    _displayID = ident;
    return YES;
}

- (void)remove {
    _display = nil;
}

@end
