#import <CoreGraphics/CoreGraphics.h>
#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// One private virtual display (CGVirtualDisplay). `start` applies its mode a
/// single time. `remove` drops the object, which is what takes the display
/// away. Nothing here can apply a mode again: doing that can leave the
/// display on the Mac after this process is gone.
@interface CornerVirtualDisplay : NSObject
@property(nonatomic, readonly) CGDirectDisplayID displayID;
- (BOOL)start;
- (void)remove;
@end

NS_ASSUME_NONNULL_END
